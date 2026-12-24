#!/usr/bin/env bash
# Rebuild ../denoise.bin, gzipped wasm (DeepFilterNet3 + voice detector) from source.
# Needs git, Rust, and: rustup target add wasm32-unknown-unknown
set -euo pipefail
cd "$(dirname "$0")"
COMMIT=7b14b895fe7fc42cab72b4a4c1e49c982bd6404b
SRC=vendor/DeepFilterNet

if [ ! -d "$SRC" ]; then
  mkdir -p "$SRC"
  git -C "$SRC" init -q
  git -C "$SRC" fetch -q --depth 1 https://github.com/Rikorose/DeepFilterNet "$COMMIT"
  git -C "$SRC" checkout -q FETCH_HEAD
fi

# HDF5 is only for training, but cargo would still clone all of it
sed -i -e '/^hdf5 = {/d' -e '/"dep:hdf5",/d' -e '/^hdf5-static = /d' "$SRC/libDF/Cargo.toml"

export RUSTFLAGS="-C target-feature=+simd128"
cargo build --release --target wasm32-unknown-unknown
gzip -9 -n -c "${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown/release/gangio_denoise.wasm" > ../denoise.bin
ls -l ../denoise.bin
