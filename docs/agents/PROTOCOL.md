# Agent team protocol (one session per phase)

**Board:** https://claude.ai/artifact/B52Y1uKDR2tBQ5dfdrvk4j (slug `518b4eb8-9077-4c69-ac5f-c3659f333c3c`)
**Plan:** `docs/production-plan.md` · **Obsidian:** `Documents/Obsidian Vault/Usta Cagir`

## Starting a phase session
1. Set the model and effort with `/model opus` and `/effort medium`. This session is the **Orchestrator**.
2. Read this file, the plan, the previous phase's handoff in `docs/agents/handoff-phase-N.md`, and the board.
3. Check out `feat/production-rewire`, or the phase branch named in the handoff.

## The loop for each card
1. Orchestrator:
   - Writes a brief with the goal, the acceptance criteria from the card, the files, and the skills to load.
   - Sets the card to `In progress` and the agent to `working`.
2. Researcher (Haiku, low): runs only if a fact may be stale. Returns a cited note, which goes to Obsidian `Research/`.
3. Coder (Sonnet, medium): implements in a worktree.
4. Tester (Sonnet, low): runs tests, `tsc`, lint and build.
   - If it fails, the card goes back to the Coder (at most 2 retries).
   - When it passes, the card moves to `Testing`, then `Review`.
5. Reviewer (Sonnet, medium): returns findings. Any P0 finding sends the card back to the Coder.
6. Integrator (Sonnet, medium): merges the work and runs the full CI locally.
7. Orchestrator:
   - Does the final check and makes a commit for the card.
   - Sets the card to `Done` and adds an event.
   - Marks the agent `idle`.

Agents never message each other. Every hand-off goes through the Orchestrator. Run at most 3 agents at once.

## Writing to the board (`db_write`, slug above)
Every write to an existing document needs `ifVersion`, so read the document first.
- **Card:** `data/board/tasks/<ID>` is `update` with `{status, updated:"<ISO time>"}`. Status is one of Todo, In progress, Testing, Review, Done, Blocked, Waiting.
- **Agent:** `data/board/agents/<orchestrator|researcher|coder|tester|reviewer|integrator>` is `update` with `{state:"working"|"idle", card}`.
- **Event:** `data/board/events/<ISO-with-dashes>-<nn>` is `set` with `{at, agent, card, msg}`. Write one per hand-off.
- **Phase:** `data/board/phases/p<N>` is `update` with `{status}`.
- **New cards:** a phase session adds acceptance criteria to its own cards when it starts.

## Ending a phase session
- Write `docs/agents/handoff-phase-N.md` covering what was done, what is open, and the commands the owner must run.
- Mirror the handoff to an Obsidian note in `Phases/`.
- Set the phase status to `Done`.
