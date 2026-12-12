#!/usr/bin/env bash
# Start Blender with the MCP for Blender server listening on localhost:9876 (no clicks), then wait for the port.
here="$(cd "$(dirname "$0")" && pwd)"
B="${BLENDER:-$(ls -d "/c/Program Files/Blender Foundation/Blender "*/blender.exe 2>/dev/null | tail -1)}"
(echo > /dev/tcp/127.0.0.1/9876) 2>/dev/null && { echo "Blender MCP already up"; exit 0; }
"$B" --python "$here/blender-mcp-start.py" >/dev/null 2>&1 &
for i in $(seq 1 60); do (echo > /dev/tcp/127.0.0.1/9876) 2>/dev/null && { echo "Blender MCP up after ${i}s"; exit 0; }; sleep 1; done
echo "Blender MCP did not start (is the add-on installed? uvx mcp-for-blender install-addon)"; exit 1
