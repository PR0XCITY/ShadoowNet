from scapy.all import IP, TCP, UDP
from collections import defaultdict
import numpy as np

class Flow:
    """Represents one network flow, identified by 5-tuple."""
    def __init__(self, src_ip, dst_ip, src_port, dst_port, protocol):
        self.src_ip = src_ip
        self.dst_ip = dst_ip
        self.src_port = src_port
        self.dst_port = dst_port
        self.protocol = protocol

        self.fwd_packets = []   # packets src -> dst
        self.bwd_packets = []   # packets dst -> src
        self.timestamps = []
        self.start_time = None
        self.last_time = None

        self.syn_count = 0
        self.rst_count = 0
        self.psh_fwd_count = 0

    def add_packet(self, pkt, direction, timestamp):
        size = len(pkt)
        self.timestamps.append(timestamp)

        if self.start_time is None:
            self.start_time = timestamp
        self.last_time = timestamp

        if direction == "fwd":
            self.fwd_packets.append(size)
            if pkt.haslayer(TCP):
                flags = pkt[TCP].flags
                if flags & 0x08:  # PSH flag
                    self.psh_fwd_count += 1
        else:
            self.bwd_packets.append(size)

        if pkt.haslayer(TCP):
            flags = pkt[TCP].flags
            if flags & 0x02:  # SYN
                self.syn_count += 1
            if flags & 0x04:  # RST
                self.rst_count += 1

    def extract_features(self) -> dict:
        """Extract the 20 features matching the trained model's schema."""
        duration = (self.last_time - self.start_time) * 1_000_000  # microseconds (CICIDS uses this unit)
        duration = max(duration, 1)  # avoid div by zero

        fwd = np.array(self.fwd_packets) if self.fwd_packets else np.array([0])
        bwd = np.array(self.bwd_packets) if self.bwd_packets else np.array([0])

        total_bytes = fwd.sum() + bwd.sum()
        total_packets = len(self.fwd_packets) + len(self.bwd_packets)

        # Inter-arrival times
        iats = np.diff(sorted(self.timestamps)) * 1_000_000 if len(self.timestamps) > 1 else np.array([0])
        fwd_times = sorted(self.timestamps[:len(self.fwd_packets)])
        bwd_times = sorted(self.timestamps[len(self.fwd_packets):])
        fwd_iat = np.diff(fwd_times) * 1_000_000 if len(fwd_times) > 1 else np.array([0])
        bwd_iat = np.diff(bwd_times) * 1_000_000 if len(bwd_times) > 1 else np.array([0])

        return {
            "Flow Duration": duration,
            "Total Fwd Packets": len(self.fwd_packets),
            "Total Backward Packets": len(self.bwd_packets),
            "Total Length of Fwd Packets": float(fwd.sum()),
            "Total Length of Bwd Packets": float(bwd.sum()),
            "Fwd Packet Length Max": float(fwd.max()),
            "Fwd Packet Length Min": float(fwd.min()),
            "Fwd Packet Length Mean": float(fwd.mean()),
            "Bwd Packet Length Max": float(bwd.max()),
            "Bwd Packet Length Mean": float(bwd.mean()),
            "Flow Bytes/s": float(total_bytes / (duration / 1_000_000)) if duration > 0 else 0,
            "Flow Packets/s": float(total_packets / (duration / 1_000_000)) if duration > 0 else 0,
            "Flow IAT Mean": float(iats.mean()),
            "Flow IAT Std": float(iats.std()) if len(iats) > 1 else 0.0,
            "Fwd IAT Mean": float(fwd_iat.mean()),
            "Bwd IAT Mean": float(bwd_iat.mean()),
            "Fwd PSH Flags": self.psh_fwd_count,
            "SYN Flag Count": self.syn_count,
            "RST Flag Count": self.rst_count,
            "Destination Port": self.dst_port,
        }


def get_flow_key(pkt):
    """Returns normalized 5-tuple key + direction relative to first-seen direction."""
    if not pkt.haslayer(IP):
        return None, None

    ip = pkt[IP]
    proto = "TCP" if pkt.haslayer(TCP) else "UDP" if pkt.haslayer(UDP) else None
    if proto is None:
        return None, None

    layer = pkt[TCP] if proto == "TCP" else pkt[UDP]
    src_port, dst_port = layer.sport, layer.dport

    # Normalize: smaller IP:port pair is always "side A" so A->B and B->A map to same flow
    a = (ip.src, src_port)
    b = (ip.dst, dst_port)

    if a <= b:
        key = (ip.src, ip.dst, src_port, dst_port, proto)
        direction = "fwd"
    else:
        key = (ip.dst, ip.src, dst_port, src_port, proto)
        direction = "bwd"

    return key, direction


def aggregate_flows(packets) -> list[Flow]:
    """Group packets into flows by 5-tuple."""
    flows = {}

    for pkt in packets:
        if not pkt.haslayer(IP):
            continue

        key, direction = get_flow_key(pkt)
        if key is None:
            continue

        if key not in flows:
            src_ip, dst_ip, src_port, dst_port, proto = key
            flows[key] = Flow(src_ip, dst_ip, src_port, dst_port, proto)

        timestamp = float(pkt.time)
        flows[key].add_packet(pkt, direction, timestamp)

    return list(flows.values())