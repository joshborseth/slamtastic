#!/bin/sh
# Unpacks the sounds for Godot: see sounds.py.
exec python3 "$(dirname "$0")/sounds.py" "$@"
