import pandas as pd
import numpy as np
from config import FEATURES, TARGET, LABEL_MAP
import os

def load_and_clean(data_dir: str = "./data") -> pd.DataFrame:
    """Load CSVs, clean, map labels, return combined dataframe."""
    
    files = [f for f in os.listdir(data_dir) if f.endswith(".csv")]
    print(f"Found {len(files)} CSV files: {files}")
    
    dfs = []
    for f in files:
        path = os.path.join(data_dir, f)
        print(f"Loading {f}...")
        df = pd.read_csv(path, encoding="utf-8", low_memory=False)
        dfs.append(df)
    
    combined = pd.concat(dfs, ignore_index=True)
    print(f"\nRaw shape: {combined.shape}")
    print(f"Columns: {list(combined.columns[:5])}... ({len(combined.columns)} total)")
    
    # Strip whitespace from column names
    combined.columns = combined.columns.str.strip()
    
    # Keep only our selected features + target
    # First check which features actually exist
    available = [f.strip() for f in combined.columns]
    selected = []
    for feat in FEATURES:
        feat_stripped = feat.strip()
        if feat_stripped in available:
            selected.append(feat_stripped)
        else:
            print(f"  WARNING: feature '{feat_stripped}' not found, skipping")
    
    target_stripped = TARGET.strip()
    df = combined[selected + [target_stripped]].copy()
    
    # Map labels
    df[target_stripped] = df[target_stripped].str.strip()
    df["label_clean"] = df[target_stripped].map(
        {k.strip(): v for k, v in LABEL_MAP.items()}
    )
    
    # Drop unmapped labels
    before = len(df)
    df = df.dropna(subset=["label_clean"])
    print(f"Dropped {before - len(df)} rows with unmapped labels")
    
    # Replace inf values
    df = df.replace([np.inf, -np.inf], np.nan)
    
    # Drop rows with NaN in features
    before = len(df)
    df = df.dropna(subset=selected)
    print(f"Dropped {before - len(df)} rows with NaN features")
    
    print(f"\nClean shape: {df.shape}")
    print(f"\nClass distribution:")
    print(df["label_clean"].value_counts())
    
    return df, selected

if __name__ == "__main__":
    df, features = load_and_clean()
    df.to_csv("./data/cleaned.csv", index=False)
    print("\nSaved cleaned.csv")