from scapy.all import rdpcap
from flow_aggregator import aggregate_flows
import sys, os, json
import joblib
import numpy as np

sys.path.append(os.path.join(os.path.dirname(__file__), "..", "ml"))
from config import MODEL_PATH, LABEL_ENCODER_PATH

ML_DIR = os.path.join(os.path.dirname(__file__), "..", "ml")
MODEL_PATH = os.path.join(ML_DIR, "models", "classifier.joblib")
LABEL_ENCODER_PATH = os.path.join(ML_DIR, "models", "label_encoder.joblib")

def load_model():
    model = joblib.load(MODEL_PATH)
    le = joblib.load(LABEL_ENCODER_PATH)
    with open(os.path.join(ML_DIR, "models", "feature_cols.json")) as f:
        feature_cols = json.load(f)
    return model, le, feature_cols


def replay_pcap(pcap_path: str):
    print(f"Reading {pcap_path}...")
    packets = rdpcap(pcap_path)
    print(f"Loaded {len(packets)} packets")

    print("Aggregating into flows...")
    flows = aggregate_flows(packets)
    print(f"Found {len(flows)} flows")

    model, le, feature_cols = load_model()

    print("\n=== Classifying flows ===\n")
    for flow in flows:
        features = flow.extract_features()

        # Build feature vector in EXACT order model expects
        try:
            vector = np.array([[features[col] for col in feature_cols]])
        except KeyError as e:
            print(f"Missing feature {e}, skipping flow")
            continue

        # Handle any inf/nan that might slip through
        vector = np.nan_to_num(vector, nan=0.0, posinf=0.0, neginf=0.0)

        prediction = model.predict(vector)[0]
        confidence = model.predict_proba(vector)[0].max()
        predicted_class = le.inverse_transform([prediction])[0]

        print(f"{flow.src_ip}:{flow.src_port} -> {flow.dst_ip}:{flow.dst_port} "
              f"[{flow.protocol}] => {predicted_class} ({confidence:.2%} confidence)")


if __name__ == "__main__":
    replay_pcap("sample.pcap")