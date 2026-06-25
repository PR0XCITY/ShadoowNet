# 🌐 ShadowNet — Real-Time Network Traffic Classifier

> A full-stack network traffic analysis platform that captures packets, extracts flow-level features, classifies traffic using a trained XGBoost model, and displays live threat detection on an animated dashboard — built on the CICIDS-2017 dataset with 99.72% accuracy.

![Python](https://img.shields.io/badge/Python-3.11-3776AB?style=flat&logo=python&logoColor=white)
![XGBoost](https://img.shields.io/badge/XGBoost-Classifier-FF6600?style=flat)
![Scapy](https://img.shields.io/badge/Scapy-Packet_Capture-4B8BBE?style=flat)
![FastAPI](https://img.shields.io/badge/FastAPI-WebSocket-009688?style=flat&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?style=flat&logo=react&logoColor=black)
![CICIDS](https://img.shields.io/badge/Dataset-CICIDS--2017-FF4757?style=flat)
![License](https://img.shields.io/badge/License-MIT-22D3EE?style=flat)

---

## What It Does

ShadowNet classifies live or PCAP-replayed network traffic into 8 categories in real time:

| Class | Description |
|---|---|
| ✅ Benign | Normal network traffic |
| ⚡ DDoS | Distributed Denial of Service |
| ⚠ DoS | Denial of Service (Hulk, Slowloris, GoldenEye, Slowhttptest) |
| ⊙ PortScan | Network reconnaissance / port scanning |
| ⊘ BruteForce | FTP/SSH credential brute force |
| ◈ Bot | Botnet C2 communication |
| ♥ Heartbleed | OpenSSL Heartbleed exploit |
| ◉ Infiltration | Network infiltration attempts |

The system aggregates raw packets into 5-tuple flows, extracts 20 statistical features per flow, classifies them in milliseconds, and streams results live to a React dashboard.

---

## Model Performance

**Training dataset:** CICIDS-2017 (Canadian Institute for Cybersecurity)
**Training samples:** 2,825,696 network flows
**Test set:** 565,140 flows (20% stratified split)

| Metric | Score |
|---|---|
| Overall Accuracy | **99.72%** |
| Weighted F1 | **1.00** |
| Macro F1 | **0.93** |

**Per-class breakdown:**

| Class | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| Benign | 1.00 | 1.00 | 1.00 | 454,265 |
| DDoS | 1.00 | 1.00 | 1.00 | 25,605 |
| DoS | 0.99 | 0.99 | 0.99 | 50,343 |
| PortScan | 0.99 | 1.00 | 1.00 | 31,761 |
| BruteForce | 0.99 | 0.99 | 0.99 | 2,766 |
| Heartbleed | 1.00 | 1.00 | 1.00 | 2 |
| Infiltration | 1.00 | 0.86 | 0.92 | 7 |
| **Bot** | **0.96** | **0.39** | **0.56** | 391 |

### Known Limitation: Bot Detection

Bot recall is 39% — the model misses 61% of actual botnet flows. This is not a model failure; it reflects a fundamental property of botnet traffic:

- Bot C2 communication uses **702 unique destination ports** (vs. DoS which uses exactly 1)
- Botnets deliberately vary connection patterns to evade signature-based detection
- With only 1,956 training samples, the model cannot learn the full variance of botnet behavior

**Production fix:** A dedicated binary Bot classifier with SMOTE oversampling, or a separate behavioral anomaly detector trained specifically on C2 beaconing patterns.

### Why the High Accuracy is Legitimate

Attack classes in CICIDS-2017 are mechanically distinct from benign traffic — DoS floods show extreme `Flow Bytes/s` and `SYN Flag Count` values that don't overlap with normal browsing. This is verified by feature analysis: `Destination Port` distribution per class shows DoS uses exactly port 80 exclusively (unique=1), while Benign spans 53,788 unique ports. The model is learning real physical network properties, not artifacts.

---

## Top Predictive Features

| Rank | Feature | Importance |
|---|---|---|
| 1 | Bwd Packet Length Mean | 17.4% |
| 2 | Total Length of Fwd Packets | 13.4% |
| 3 | Flow Bytes/s | 12.2% |
| 4 | Flow IAT Std | 8.9% |
| 5 | Fwd Packet Length Max | 8.1% |

Backward packet size being the strongest predictor aligns with network security research: attack responses (or lack thereof) have characteristically different size profiles than normal bidirectional communication.

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                   Input Sources                         │
│   Live Capture (Scapy)    │    PCAP Replay (rdpcap)     │
└───────────────┬───────────┴────────────────┬────────────┘
                │                            │
                ▼                            ▼
┌─────────────────────────────────────────────────────────┐
│              Flow Aggregator                            │
│  Group packets by 5-tuple (src_ip, dst_ip,             │
│  src_port, dst_port, protocol)                         │
│  Extract 20 flow-level statistical features            │
│  (packet sizes, IATs, flag counts, byte rates)         │
└──────────────────────────┬──────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────┐
│              ML Classifier                              │
│  XGBoost (99.72% accuracy on CICIDS-2017)              │
│  Output: class label + confidence score                │
└──────────────────────────┬──────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────┐
│         FastAPI WebSocket Server                        │
│  Stream classified flows at 150ms intervals            │
│  Compute live threat statistics                        │
└──────────────────────────┬──────────────────────────────┘
                           │ WebSocket
                           ▼
┌─────────────────────────────────────────────────────────┐
│              React Dashboard                            │
│  - Live flow feed (color-coded by threat class)        │
│  - SVG donut chart (traffic composition)               │
│  - Threat rate gauge (SVG ring)                        │
│  - Stat cards: total / benign / threats / threat%      │
│  - Per-class progress bars                             │
└─────────────────────────────────────────────────────────┘
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| ML Model | XGBoost (beat RandomForest: 99.72% vs 99.15%) |
| Training Data | CICIDS-2017 (2.8M flows, 8 classes) |
| Packet Capture | Scapy (`rdpcap` for PCAP, `sniff` for live) |
| Feature Extraction | Custom `Flow` class — 20 statistical features |
| Backend | FastAPI + WebSockets |
| Frontend | React + Vite (custom SVG charts — no chart library) |
| Streaming | WebSocket (150ms paced for live-feed UX) |
| Model Storage | joblib (classifier + label encoder + feature schema) |

---

## Project Structure

```
shadownet/
├── ml/
│   ├── config.py            # Feature list, label map, model paths
│   ├── prepare_data.py      # CICIDS-2017 loading, cleaning, saving
│   ├── train.py             # RF + XGBoost training, evaluation, save
│   ├── test_inference.py    # Model load + sanity check
│   ├── MODEL_CARD.md        # Full evaluation documentation
│   └── models/
│       ├── classifier.joblib      # Trained XGBoost model
│       ├── label_encoder.joblib   # LabelEncoder (8 classes)
│       ├── feature_cols.json      # Feature schema (order matters)
│       └── eval_report.json       # Per-class metrics
├── capture/
│   ├── flow_aggregator.py   # Flow class + aggregate_flows()
│   ├── pcap_replay.py       # PCAP → flows → predictions (CLI)
│   └── sample.pcap          # Sample capture for demo
├── backend/
│   ├── main.py              # FastAPI + WebSocket + file upload
│   ├── services/
│   │   └── classifier.py   # ML inference service
│   └── uploads/             # Uploaded PCAP files
├── frontend/
│   ├── src/
│   │   ├── App.jsx          # Full dashboard (self-contained)
│   │   ├── hooks/
│   │   │   └── useWebSocket.js
│   │   └── utils/
│   │       └── colors.js
│   └── package.json
└── README.md
```

---

## Run Locally

**Prerequisites:** Python 3.11+, Node.js 18+

### Option 1: PCAP Demo Mode (recommended — no sudo needed)

```bash
# Backend
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# Mac/Linux:
source venv/bin/activate

pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

```bash
# Frontend (new terminal)
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` → upload any `.pcap` file → click Start Analysis → watch live classification.

### Option 2: Retrain the Model

```bash
# Download CICIDS-2017 MachineLearningCSV.zip from:
# https://www.unb.ca/cic/datasets/ids-2017.html
# Extract CSVs to ml/data/

cd ml
pip install -r requirements.txt
python prepare_data.py   # cleans + saves cleaned.csv (~2.8M rows)
python train.py          # trains RF + XGBoost, saves best model
```

### Option 3: Live Capture (Linux/Mac only — requires root)

```bash
sudo python capture/pcap_replay.py --live --interface eth0
```

---

## Sample PCAP Files for Testing

| Source | URL | Content |
|---|---|---|
| Wireshark Wiki | https://wiki.wireshark.org/SampleCaptures | HTTP, DNS, various protocols |
| NetResec | https://www.netresec.com/?page=PcapFiles | Attack traffic samples |
| PCAP-ATTACK | https://github.com/shramos/pcap-attack | Labeled attack captures |

---

## What I Learned

- Feature engineering matters more than model choice — the 20-feature selection outperformed using all 78 original features (less overfitting, faster inference)
- Class imbalance analysis before training is not optional — Bot's 39% recall is explained by its behavioral evasion strategy, not a model bug
- The gap between weighted F1 (1.00) and macro F1 (0.93) is the honest accuracy story — always report both
- 5-tuple flow normalization (canonicalizing src/dst so A→B and B→A map to the same flow key) is a subtle but critical correctness issue
- WebSocket pacing (150ms between flow events) dramatically improves dashboard UX — without it, the UI freezes processing a batch of 3,000 flows

---

## License

MIT — free to use, modify, and distribute.
