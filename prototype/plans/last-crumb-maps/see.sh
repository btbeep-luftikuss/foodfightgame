#!/bin/bash
# ./see.sh NN : checks specs/NN.json and draws pics/NN-plan.png and pics/NN-3d.jpg (one at a time: shared computer)
cd "$(dirname "$0")"; python3 check.py specs/$1.json; flock /tmp/crumb-maps.draw timeout 60 node draw.mjs specs/$1.json
