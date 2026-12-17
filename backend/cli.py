"""Ask the agent one question from the terminal: python -m backend.cli "question"."""

import asyncio
import json
import sys

from mcp import Client

from backend.agent import mcp_server_params, run


async def main(question: str) -> None:
    async with Client(mcp_server_params()) as mcp:
        async for event in run([{"role": "user", "content": question}], mcp):
            match event["type"]:
                case "token":
                    print(event["text"], end="", flush=True)
                case "tool_call":
                    print(f"\n→ {event['tool']}({json.dumps(event['args'])})")
                case "tool_result":
                    print(f"  ← {'ERROR ' if event['is_error'] else ''}{event['result'][:300]}")
                case "dashboard":
                    print(f"\n[dashboard] {json.dumps(event['spec'])}")
                case "error":
                    print(f"\n[error] {event['message']}")
                case "done":
                    print(f"\n[done] {event['usage']}")


if __name__ == "__main__":
    asyncio.run(main(" ".join(sys.argv[1:])))
