import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import LabelEncoder
from sklearn.metrics import classification_report, confusion_matrix
from xgboost import XGBClassifier
import joblib
import json
from config import MODEL_PATH, LABEL_ENCODER_PATH

def train(data_path: str = "./data/cleaned.csv"):
    print("Loading cleaned data...")
    df = pd.read_csv(data_path, low_memory=False)
    
    # Separate features and target
    feature_cols = [c for c in df.columns if c not in ["Label", "label_clean"]]
    X = df[feature_cols].values
    y = df["label_clean"].values
    
    # Encode labels
    le = LabelEncoder()
    y_encoded = le.fit_transform(y)
    print(f"\nClasses: {list(le.classes_)}")
    
    # Train/test split — stratified to preserve class ratios
    X_train, X_test, y_train, y_test = train_test_split(
        X, y_encoded,
        test_size=0.2,
        random_state=42,
        stratify=y_encoded
    )
    print(f"\nTrain: {X_train.shape}, Test: {X_test.shape}")
    
    # ── Model 1: Random Forest ──
    print("\nTraining Random Forest...")
    rf = RandomForestClassifier(
        n_estimators=100,
        max_depth=20,
        class_weight="balanced",   # handles class imbalance
        n_jobs=-1,                 # use all CPU cores
        random_state=42
    )
    rf.fit(X_train, y_train)
    rf_score = rf.score(X_test, y_test)
    print(f"Random Forest accuracy: {rf_score:.4f}")
    
    # ── Model 2: XGBoost ──
    print("\nTraining XGBoost...")
    xgb = XGBClassifier(
        n_estimators=100,
        max_depth=6,
        learning_rate=0.1,
        n_jobs=-1,
        random_state=42,
        eval_metric="mlogloss",
        verbosity=0
    )
    xgb.fit(X_train, y_train)
    xgb_score = xgb.score(X_test, y_test)
    print(f"XGBoost accuracy: {xgb_score:.4f}")
    
    # Pick best model
    best_model = rf if rf_score >= xgb_score else xgb
    best_name = "RandomForest" if rf_score >= xgb_score else "XGBoost"
    print(f"\nBest model: {best_name} ({max(rf_score, xgb_score):.4f})")
    
    # ── Detailed evaluation ──
    y_pred = best_model.predict(X_test)
    print("\n=== Classification Report ===")
    print(classification_report(y_test, y_pred, target_names=le.classes_))
    
    # ── Feature importance ──
    feature_importance = dict(zip(
        feature_cols,
        best_model.feature_importances_.tolist()
    ))
    top_features = sorted(feature_importance.items(), key=lambda x: x[1], reverse=True)[:10]
    print("\n=== Top 10 Features ===")
    for feat, imp in top_features:
        print(f"  {feat}: {imp:.4f}")
    
    # ── Save everything ──
    joblib.dump(best_model, MODEL_PATH)
    joblib.dump(le, LABEL_ENCODER_PATH)
    
    # Save feature list (critical — must match training order at inference)
    with open("./models/feature_cols.json", "w") as f:
        json.dump(feature_cols, f)
    
    # Save evaluation results
    report = classification_report(
        y_test, y_pred,
        target_names=le.classes_,
        output_dict=True
    )
    with open("./models/eval_report.json", "w") as f:
        json.dump(report, f, indent=2)
    
    print(f"\nSaved model to {MODEL_PATH}")
    print(f"Saved label encoder to {LABEL_ENCODER_PATH}")
    print("Saved feature_cols.json and eval_report.json")
    print("\nTraining complete.")

if __name__ == "__main__":
    train()