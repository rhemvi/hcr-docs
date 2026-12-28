## Run the examples

Start a web server in one project, watch it from another, then manage both from a directory with no Taskfile. Use the same terminal throughout. Every time you press `q`, you’ll return to your shell without stopping the tasks.

You’ll need HCR, Git, Python 3.7 or newer, curl and a free port `8765`. The server only listens on localhost. You don’t need Node.js or the website’s dependencies.

### 1. Clone the examples

```sh
git clone https://github.com/rhemvi/hcr-docs.git
cd hcr-docs/examples
```

Already reading this in your checkout? Start in the `examples` directory.

### 2. Start the web server

Detached tasks and the dashboard require [Herdr Core](https://github.com/herdrdev/herdr-core#install). Run the commands one at a time in an interactive terminal. If Core is missing, `hcr check --detach` offers to install and start it. If Core is stopped, HCR offers to start it. Type `y` to accept.

```sh
cd web
hcr --list
hcr check --detach
hcr
```

The `web` project has three tasks. You only started `check`, but its dependencies do the setup:

- `build` writes **Hello from HCR** to `public/index.html`.
- `serve` starts a Python server. Its HTTP readiness check waits for a `200` response from `http://127.0.0.1:8765/`.
- `check` fetches the page once the server is ready, then exits.

Wait for `serve` to show **Ready** and `check` to show **Completed**. Select `check` with the arrow keys and press `Enter` to see **Hello from HCR** in its logs. Press `Esc`, then `q`.

Back in the shell, compare the active list with the finished task’s output:

```sh
hcr ls
hcr logs check
```

`serve` is still active. `check` has left the list, but its output is still available.

### 3. Switch projects and start the monitor

```sh
cd ../monitor
hcr
```

In **All**, `poll` is your local task. The web server is still running under **Other projects**. The finished `build` and `check` tasks stayed in `web`.

Select `poll` and press `s` to start it. It requests the page every three seconds. Its `ready.log` check looks for **Hello from HCR** in the output. Once the card shows **Ready**, press `Enter` and wait for a few responses. Press `/`, type `hello` and press `Enter`. Use `n` and `N` to move between matches, `G` to follow new responses again and `Esc` to return to the cards.

Press `Tab` for **Project** to see just `poll`. Press `Tab` again for **This PC** to see both services. One more `Tab` opens **Remote**. Both examples run locally, so neither appears there. Press `q` to leave them running.

### 4. Open HCR outside both projects

```sh
cd ..
hcr ls --json
hcr logs -d monitor poll --tail 3
hcr
```

You’re back in `examples`, which has no Taskfile. Look for `serve` and `poll` in the `tasks` array. The log command uses `-d` to find `poll` in `monitor` and prints up to three lines without attaching.

In **All**, press `m`, type `local` and press `Enter`. Press `p`, type `web` and press `Enter` to narrow those cards to paths containing `web`. Select `serve` and press `Enter` to see the monitor’s `GET` requests in the server logs.

Press `Esc` to return to the cards, then `a` to attach to the live server terminal. Press `Ctrl+]` to detach without interrupting the server. Press `Esc` to clear the filters, then `q` to leave the dashboard.

### 5. Stop just the examples

From `examples`, stop the monitor first so it doesn’t keep requesting a stopped server:

```sh
hcr -d monitor down
hcr -d web down
hcr ls
```

Neither example should appear in the active list. Other projects are unaffected. Run `hcr -d web` to revisit the finished tasks and their logs, then press `q`.

To discard the example logs, run `hcr clean-history -d monitor` and `hcr clean-history -d web` separately. Check each project path before answering `y`. Skip this step to keep the results.
