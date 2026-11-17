# Agentwardrobe Intent

Hey, so I want to create a e-commerce website that sells clothes, and I want basically a functionality where I'm going to allow an AI agent to visit this e-commerce website, and I'm going to- Mm-hmm ... basically be able to track what the AI agent is doing as well as look at its... Maybe connect to the user intent as well, and yeah, somehow get what the user asked the AI agent to do, track what the AI agent does, and then I also want a feature for an LLM as a judge at the end before the agent presses checkout just to verify everything looks in order. Okay. Very simply, I want a fake e-commerce website that sells clothes, but in the future, I'm going to use this website for this purpose that I've described, tracking the behavior of AI agents. So if that requires a specific implementation, let's design, let's... Delegate it, delegate on it in the plan mode. But I want a very sleek e-commerce website, something maybe similar to existing e-commerce websites like Amazon or whatever else is out there. Yeah, let's plan and delegate.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://agentwardrobe-intent.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/b9ef0c20-2471-4355-aca2-9e8dc68d9caf).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Merchant-controlled checkout demo

See [demo operations and rehearsal](agent-checkout-operations.md) for backend prerequisites, MCP setup, shopper confirmation, one-time browser launches, checkout and evidence export. Start at `/connect`; merchant controls are at `/agent-sessions`. Cart and demo receipts are server-owned.
