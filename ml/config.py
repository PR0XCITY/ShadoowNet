

FEATURES = [
    " Flow Duration",
    " Total Fwd Packets",
    " Total Backward Packets",
    "Total Length of Fwd Packets",
    " Total Length of Bwd Packets",
    " Fwd Packet Length Max",
    " Fwd Packet Length Min",
    " Fwd Packet Length Mean",
    " Bwd Packet Length Max",
    " Bwd Packet Length Mean",
    " Flow Bytes/s",
    " Flow Packets/s",
    " Flow IAT Mean",
    " Flow IAT Std",
    " Fwd IAT Mean",
    " Bwd IAT Mean",
    " Fwd PSH Flags",
    " SYN Flag Count",
    " RST Flag Count",
    " Destination Port",
]

TARGET = " Label"


LABEL_MAP = {
    "BENIGN": "Benign",
    "DDoS": "DDoS",
    "PortScan": "PortScan",
    "Bot": "Bot",
    "Web Attack \x96 Brute Force": "WebAttack",
    "Web Attack \x96 XSS": "WebAttack",
    "Web Attack \x96 Sql Injection": "WebAttack",
    "FTP-Patator": "BruteForce",
    "SSH-Patator": "BruteForce",
    "DoS slowloris": "DoS",
    "DoS Slowhttptest": "DoS",
    "DoS Hulk": "DoS",
    "DoS GoldenEye": "DoS",
    "Heartbleed": "Heartbleed",
    "Infiltration": "Infiltration",
}

MODEL_PATH = "./models/classifier.joblib"
LABEL_ENCODER_PATH = "./models/label_encoder.joblib"