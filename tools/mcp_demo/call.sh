#!/bin/zsh
# Live MCP call to the deployed Flow Doctor (production) through mcp-remote; prints the key fields.
# usage: call.sh <tool> <projectKey>
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
npx -y @modelcontextprotocol/inspector --cli npx -y mcp-remote https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f \
  --method tools/call --tool-name "$1" --tool-arg projectKey="$2" 2>/dev/null | python3 -c '
import json,sys
j=json.loads(json.load(sys.stdin)["content"][0]["text"])
t=j.get("today") or []
print("  score:", j["score"], "/ 100    blocked:", j["blockedCount"])
print("  today:", t[0]["line"] if t else "Nothing to unblock.")
if t: print("  why:  ", t[0]["why"].split(". Backlog")[0] + ".")'
