"""
WebSocket Replay endpoint — /ws/replay

Accepts a JSON message with { "file_id": "..." }, loads the uploaded PCAP,
aggregates packets into flows, classifies each flow, and streams results
back over the WebSocket connection in real time.
"""

import asyncio
import json
import logging
import sys
import os
from pathlib import Path

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

# Add project root to path so we can import the capture module
_PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(_PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(_PROJECT_ROOT))

from capture.flow_aggregator import aggregate_flows  # noqa: E402
from Backend.services.analytics import AnalyticsTracker  # noqa: E402

logger = logging.getLogger("shadownet.replay")

router = APIRouter()

REPLAY_DELAY_SECONDS = 0.15  # 150 ms between flow results for live-feed effect


@router.websocket("/ws/replay")
async def websocket_replay(websocket: WebSocket):
    """
    WebSocket replay handler.

    Protocol:
    1. Client sends: { "file_id": "<id>" }
    2. Server streams flow results as JSON messages
    3. Server sends final analytics summary
    4. Server sends { "type": "complete" }
    """
    await websocket.accept()
    logger.info("WebSocket client connected")

    try:
        # Wait for replay request
        raw = await websocket.receive_text()
        request = json.loads(raw)
        file_id = request.get("file_id")

        if not file_id:
            await websocket.send_json({"type": "error", "detail": "Missing file_id"})
            await websocket.close()
            return

        # Locate the uploaded file
        upload_dir: Path = websocket.app.state.upload_dir
        matching = list(upload_dir.glob(f"{file_id}.*"))

        if not matching:
            await websocket.send_json(
                {"type": "error", "detail": f"File not found: {file_id}"}
            )
            await websocket.close()
            return

        pcap_path = matching[0]
        logger.info("Replaying %s", pcap_path)

        # Send status: loading
        await websocket.send_json(
            {"type": "status", "message": "Loading PCAP file..."}
        )

        # Load packets (CPU-bound — run in thread pool)
        from scapy.all import rdpcap

        loop = asyncio.get_event_loop()
        packets = await loop.run_in_executor(None, rdpcap, str(pcap_path))

        await websocket.send_json(
            {
                "type": "status",
                "message": f"Loaded {len(packets)} packets. Aggregating flows...",
            }
        )

        # Aggregate into flows (CPU-bound)
        flows = await loop.run_in_executor(None, aggregate_flows, packets)

        await websocket.send_json(
            {
                "type": "status",
                "message": f"Found {len(flows)} flows. Starting classification...",
            }
        )

        # Classify and stream
        classifier = websocket.app.state.classifier
        tracker = AnalyticsTracker()

        for idx, flow in enumerate(flows):
            result = classifier.classify_flow(flow)
            tracker.record(result["classification"])

            message = {
                "type": "flow",
                "index": idx + 1,
                "total": len(flows),
                **result,
                "analytics": tracker.snapshot(),
            }

            await websocket.send_json(message)
            await asyncio.sleep(REPLAY_DELAY_SECONDS)

        # Final summary
        await websocket.send_json(
            {
                "type": "complete",
                "message": "Replay complete",
                "analytics": tracker.snapshot(),
            }
        )

        # Clean close so client onclose sees wasClean=true
        await websocket.close(code=1000, reason="Replay complete")

        logger.info(
            "Replay complete — %d flows, %.1f%% threats",
            tracker.total_flows,
            tracker.threat_percentage,
        )

    except WebSocketDisconnect:
        logger.info("WebSocket client disconnected")
    except json.JSONDecodeError:
        logger.warning("Invalid JSON received on WebSocket")
        try:
            await websocket.send_json(
                {"type": "error", "detail": "Invalid JSON format"}
            )
            await websocket.close()
        except Exception:
            pass
    except Exception as exc:
        logger.exception("Replay error: %s", exc)
        try:
            await websocket.send_json(
                {"type": "error", "detail": f"Server error: {str(exc)}"}
            )
            await websocket.close()
        except Exception:
            pass
