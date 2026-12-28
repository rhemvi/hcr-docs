## Task and Taskfiles

[Task](https://taskfile.dev/) is the engine behind HCR. One of its strengths is that a short, readable Taskfile can describe both a one-line command and the work that has to happen before it. Thanks to the Task maintainers and contributors, HCR can use those definitions directly. Most existing Taskfiles work unchanged.

Use the **[official Task guide](https://taskfile.dev/docs/guide)** to learn how to write tasks, pass variables, include other Taskfiles and cache builds. The **[Taskfile schema](https://taskfile.dev/docs/reference/schema)** lists the supported keys and types. HCR adds [persistent runs](#detached-runs), [remote machines](#remote-machines), the [dashboard](#dashboard) and the [ready extension](#service-readiness) described below.

### Using an existing project

Run `hcr` in the directory containing the Taskfile. HCR doesn’t search parent directories. Use `-d` to select another directory, or `-t` to choose a specific Taskfile.

```sh
hcr --list                  # Tasks with descriptions
hcr --list-all              # All public tasks
hcr --summary build         # Inspect a task
hcr --dry build             # Preview commands
hcr build                   # Run in this terminal
hcr -d ../api --list        # Look in another project
```

For ordinary Task invocations, replace `task` with `hcr`. Use `hcr --init` to create a Taskfile, `hcr --watch build` to rebuild on changes or `hcr --status build` to check whether `build` is up to date. Listing, summaries, completion and dry runs skip shell expressions and remote downloads. For example, `hcr --list --json` omits status checks.

The embedded engine understands Task’s CLI flags, `.taskrc.yml` and `TASK_*` settings. Use `hcr --help` for the flags in your build. To force colored listings in a pipe, use `--color=true`; to disable color, use `--color=false`. A nonempty `NO_COLOR` overrides both. Otherwise the flag takes precedence over `TASK_COLOR`, then `.taskrc.yml`, then `FORCE_COLOR`, `CI=true` and terminal detection.

## Command line

Use `hcr --help` for the overview, `hcr run --help` for Task flags and `hcr COMMAND --help` for a specific command. Subcommands have their own help too, such as `hcr project add --help`.

| To inspect… | Use |
| --- | --- |
| Taskfile definitions | `hcr --list` or `hcr --list-all` |
| Running and pending tasks | [`hcr ls` or `hcr ls --json`](#inspect-active-runs) |
| Saved remote paths | [`hcr project ls`](#register-a-remote-project) |
| Output without taking control | [`hcr logs TASK` or `hcr logs ADDRESS`](#read-logs-from-the-shell) |
| The local setup and remote compatibility | [`hcr doctor`](#diagnostics) |

`hcr build` is shorthand for `hcr run build`. Use the explicit form if the first task is named `run`, `ls`, `logs`, `doctor`, `project`, `attach`, `kill`, `restart`, `down`, `kill-all` or `clean-history`. For example, `hcr run down --dry` previews the Taskfile task named `down`. **`hcr down` stops the project immediately.** HCR rejects `hcr --dry down` rather than treating it as a preview. `hcr up` is an ordinary task invocation.

Flags can go before or after their command, but only that command’s flags apply. For example, `hcr --on mini doctor` and `hcr doctor --on mini` are equivalent. `-f` means **follow** for `logs` and **force** for Task. To pass variables and arguments to a task, use `hcr run TASK VAR=value -- args`.

`-d DIR` (or `--dir DIR`) selects a project. `ls`, `kill-all` and `clean-history --all` reject it because they span projects. For `logs`, `attach` and `kill`, `-d` resolves task names; it does **not** restrict terminal addresses to that directory. Remote project registration takes a path directly, not `-d`.

## Detached runs

Use a foreground run when your shell needs the result of a command. Use a managed run when you want to close the terminal, switch projects or return to an interactive process later.

| Invocation | What happens |
| --- | --- |
| `hcr build` | Runs in your terminal and waits for success or failure. No Core required. |
| `hcr build --detach` | Submits a managed run to Core and returns immediately after submission. |
| `hcr --on mini -d /srv/api serve --detach` | Submits `serve` to Core on the [remote machine](#remote-machines) named `mini`. |
| `hcr` | Opens the dashboard. Starting a task here also creates a managed run. |

Pass `--detach` with an explicit task name, not with a lifecycle command like `restart`. The detached command prints a run name and the coordinator’s terminal address.

**A successful submission is not a successful build.** Dependencies, checks and commands may still be pending. Use `hcr ls` for active work, `hcr logs build -f` to follow output and the project dashboard for final results. For a script that must fail when an ordinary build fails, use the foreground form.

### Watch mode and status checks

Use `hcr --watch build` in the foreground to rebuild when files change. **Managed tasks run once** even with `--watch` or `watch: true`. Detached and remote launches print a notice on standard error. The dashboard shows it in the footer. A command with its own file watcher, such as `npm run dev`, can still keep running under Core.

Use `hcr --status build` in the foreground so your script gets the freshness check’s exit code. HCR rejects `--status` with `--detach`.

### What stays running?

A coordinator reads the Taskfile once per run and tracks progress. Core owns the command terminals. Closing your shell or pressing `q` in the dashboard leaves them running. Editing the Taskfile affects future runs, not one already in progress. This does not turn a command into an automatically restarting system service.

The dashboard includes HCR-managed tasks in your local Core session, active tasks on connected machines and tasks from [registered remote projects](#register-a-remote-project). A foreground `hcr build`, an unrelated process or a terminal you opened directly in Core won’t appear as an HCR task.

### Running more than one project

Suppose both `storefront` and `payments` have a task named `serve`. From their parent directory:

```sh
hcr -d storefront serve --detach
hcr -d payments serve --detach
hcr ls
```

Use `hcr logs -d payments serve` to read one project’s output or the terminal address from `hcr ls` to choose a particular instance. Finished jobs disappear from `ls`, not from the project’s history.

## Inspect active runs

Run `hcr ls` from any directory. It lists running and pending tasks across local projects and connected machines, including work started from other shells. The **TERMINAL** column distinguishes tasks with the same name. The machine prefix matters even when two terminals have the same number.

```text
PROJECT          TASK     TERMINAL  STATE
"/srv/api"       "serve"  t7        Ready
"/srv/api"       "serve"  mini/t7   Ready
```

Use `t7` for the local service or `mini/t7` for the remote one. A [waiting parent](#waiting-parents-and-parallel-commands) shows its coordinator’s address for cancellation, not a terminal you can attach to.

### Machine-readable output

For scripts, use `hcr ls --json` (or `hcr ls -j`). Unlike `hcr --list --json`, which describes a Taskfile, this returns an object with two arrays:

| Array | Fields in each entry |
| --- | --- |
| `tasks` | `machine` (empty string for local), `project`, `task`, `terminal`, `state` and, when available, `created_ms` (creation time in Unix milliseconds). |
| `machines` | Core machine `id`, `name`, connection `state`, counts of `live` and `pending` tasks, and a `partial` flag. |

**An empty task list doesn’t prove that every machine is idle.** Text mode warns on standard error when results may be incomplete. In JSON, check that each expected machine is present, its `state` is `connected` and `partial` is `false`. For example, with [jq](https://jqlang.org/), list machines whose results you can’t rely on:

```sh
hcr ls --json | jq '.machines[] | select(.state != "connected" or .partial)'
```

## Remote machines

Run `hcr` on your computer to manage tasks on machines connected to your Herdr Core session. You’ll also see active HCR tasks started directly on a connected machine. See [how one dashboard brings local and remote tasks together](../#targets).

### Connect a machine

Install [HCR v0.1.0](#installation) or a compatible newer release on both computers. Make sure the remote Core server can find `hcr` on its `PATH`. The project, Taskfile and dependencies must already be on the remote machine.

HCR uses machines registered through Herdr Desktop or the Core CLI. If you can already SSH to a host called `mac-mini`, register it locally under the name `mini`. Skip the first command if it’s already registered.

```sh
hc machine add mac-mini --name mini
hc machine ls
```

Look for **connected** next to `mini`. Use the name from `hc machine ls` in HCR commands. Run [`hcr doctor --on mini`](#diagnostics) locally to check that the remote HCR is compatible and reaches the expected Core session.

### Register a remote project

Connecting a machine is enough to see its **active** tasks. Register a project if you also want to start idle tasks from the dashboard or read their most recent finished results. Registration is optional for [CLI launches](#launch-from-your-local-terminal). HCR doesn’t scan the machine for projects.

```sh
hcr project add --on mini /srv/api
hcr project ls
hcr project ls --on mini
```

`add` asks HCR on `mini` to read the public tasks in that directory without running them. Both builds must support project discovery. The Taskfile must expose at least one public task. Pass the directory **directly**, not with `-d`. Omit it for the remote home directory, or use a path relative to that home.

Open `hcr` locally. In **All** or **Remote**, find `mini · api`. Select an idle task and press `s` to start it with the remote defaults. Press `Enter` to inspect retained output after it finishes. HCR periodically refreshes the definitions and checks the task again before starting it. If you need specific variables or arguments, launch it from the shell instead.

`hcr project ls` (also `hcr project list`) shows the machine name, machine ID and canonical path saved in your local Core session. Registrations follow the machine ID across renames. Giving its old name to a different machine won’t transfer the projects.

To unregister a project, use the absolute path from the listing:

```sh
hcr project remove --on mini /srv/api
```

You can omit the path only if that machine has exactly one registration. For a machine marked **(missing)**, pass its listed ID instead of the name after `--on`. Removing a registration doesn’t stop tasks, erase logs or disconnect the machine. Active tasks remain visible while connected.

### Launch from your local terminal

Suppose the Taskfile on `mini` defines a task called `serve` in `/srv/api`. To try the [sample Taskfile](#sample-taskfile) instead, save it on that machine and substitute its directory for `/srv/api`.

```sh
hcr --on mini -d /srv/api serve --detach
hcr ls
```

- **Choose the project** with `-d`. An absolute path refers to the remote filesystem. A relative path starts at the remote user’s home directory, which is also the default if you omit `-d`.
- **Launch with `--detach`.** Core invokes HCR on `mini` with your explicit arguments. That copy of HCR uses its own Core session, Taskfile, environment and ready services. HCR doesn’t sync files, install dependencies or forward your local environment.
- **Check the run** with `hcr ls`. The submission receipt identifies the coordinator and confirms that Core accepted the run. The task can still fail. Look in the **TERMINAL** column for the task’s live address. If submission times out or the connection drops, check for the run before submitting it again.

### Control a remote run

Open the [dashboard](#dashboard) locally and switch to **Remote**. Select a task and press `Enter` for logs or `a` to attach to a live terminal. Press `s` on a card to stop the task. For a waiting parent, this cancels the entire run.

From the command line, use the full address from `hcr ls`. Replace the addresses below with your own.

```sh
hcr logs mini/t7 -f  # Press Ctrl+C to stop following
hcr attach mini/t7   # Press Ctrl+] to detach
hcr restart mini/t7
hcr ls               # Look up the replacement terminal
hcr kill mini/t12
```

You can also restart by name with `hcr restart --on mini -d /srv/api serve`. Leave off `--detach` for restarts.

Use `R` or restart by address for an active primary task, even while it waits for a dependency. These shortcuts read the project’s default Taskfile and use the task’s current defaults. They can’t restart a secondary parallel instance. To supply the original variables or arguments again, stop the task and launch it with those values.

Use `--on` for detached launches, named restarts, `project` commands, `doctor` and the maintenance commands below. Run `hcr ls` locally for all machines. For `logs`, `attach` and `kill`, use a qualified address such as `mini/t7`. Foreground execution, Taskfile inspection and status checks stay local.

### Remote shutdown and cleanup

**Check the machine and path first.** Run `hcr doctor --on mini` and `hcr ls` before making changes. Replace `mini` and `/srv/api` with your own machine name and remote directory. Choose one command for the scope you need.

| Command | Effect on `mini` |
| --- | --- |
| `hcr down --on mini -d /srv/api` | Immediately stop this project’s runs and cancel pending startup. Keep history. |
| `hcr kill-all --on mini` | Preview HCR runs across **every project** in the remote Core session. Confirm to stop them and keep history. |
| `hcr kill-all --on mini --clean` | One confirmation stops those runs and clears all finished history and logs, including earlier runs. Still prompts if only cleanup remains. |
| `hcr clean-history --on mini -d /srv/api build` | Immediately clear finished results and logs for `build` in this project. |
| `hcr clean-history --on mini -d /srv/api` | Immediately clear finished history and logs for this project. |
| `hcr clean-history --on mini --all` | Immediately clear finished history and logs across every project on this machine. |

**Remote `clean-history` never prompts**, even with `--all`. Running tasks keep their history. Project operations require `-d DIR` even for a registered project. Neither `kill-all` nor `clean-history --all` accepts a directory or task name. Remote maintenance rejects `-y` and `--yes`.

For remote `kill-all`, review the machine name and active runs before typing `y` or `yes`. Press `Enter` to cancel. Plain `kill-all` skips the prompt when there’s nothing to stop. HCR checks the machine identity and active runs again before applying your confirmation. If either changed, rerun the command and review the new preview.

`--on` selects one connected machine. HCR refuses to target the local Core through a remote alias. A missing or disconnected machine never triggers local shutdown or cleanup. If the connection drops mid-operation, reconnect and check the remote runs and logs before retrying.

## Controlling tasks

Commands that take a task name resolve it in the selected directory. `attach`, `kill` and `restart` also accept active terminal addresses. For [remote runs](#control-a-remote-run), include the machine prefix. Replace `t7` with the address from your own `hcr ls` output.

| Command | Scope and effect |
| --- | --- |
| `hcr attach serve` | Open the local service’s live terminal. Detach with `Ctrl+]`. |
| `hcr attach t7` | Attach to a specific active terminal, even in another project. |
| `hcr kill serve` | Stop the local task or cancel its pending run. |
| `hcr kill t7` | Stop the identified command or cancel a waiting run by its coordinator address. |
| `hcr restart serve` | Stop the local task if active and submit a fresh managed run with current defaults, not its original arguments. No `--detach` needed. |
| `hcr restart t7` | Restart the active task from its own project directory. Use `-d DIR` if you’re elsewhere. |
| `hcr -d storefront down` | Stop active tasks and pending startup in `storefront` without confirmation. |
| `hcr kill-all` | Preview HCR work across all local projects in this Core session. Confirm with `y` or `yes` to stop it. |

`kill`, `restart` and `down` act without a shutdown confirmation. To stop one project, use `down` with `-d DIR`. It rejects task names and trailing `--` arguments. For another machine, see [Remote shutdown and cleanup](#remote-shutdown-and-cleanup). See [History and cleanup](#history-and-cleanup) for confirmation and scripting rules.

If a local task is literally named `t7`, the task name takes precedence over the address. Use the dashboard to select the exact card. If a local task is named `mini/t7` and a remote terminal has that address, HCR rejects the ambiguous request.

### Waiting parents and parallel commands

When `deploy` calls `build` and `build` calls `compile`, both parents can show **Waiting** while `compile` runs. Their cards identify the task they’re waiting for. A waiting parent has no live shell of its own. Its address points to the coordinator.

**Stopping a waiting parent cancels the entire run**, including commands that haven’t started yet. To choose between waiting runs of the same task, use the coordinator address from `hcr ls`.

Ordinary parallel calls can run in separate terminals, even with the same task name. Task’s `run` policy determines which calls execute. Select a card or use the terminal address to distinguish active instances. Services with `ready` share a live instance instead.

## Service readiness

A normal dependency must finish successfully before its dependent runs. A database or development server may never exit. Put `ready` on the **service task** so HCR can start its dependents while the service keeps running.

Use `--detach` or start from the dashboard. A foreground invocation fails if the task or one of its dependencies needs `ready`; HCR won’t silently move it into Core.

### Example: migrate after PostgreSQL starts

This example assumes PostgreSQL is installed, `./data` is an initialized cluster and the project has a Go migration command. For a standalone example without a database, use the [sample Taskfile](#sample-taskfile).

```yaml
version: '3'

tasks:
  database:
    cmds:
      - postgres -D ./data -p 5432
    ready:
      cmd: pg_isready -h 127.0.0.1 -p 5432
      interval: 1s
      timeout: 30s

  migrate:
    deps: [database]
    cmds:
      - go run ./cmd/migrate
```

Run `hcr migrate --detach`. The database shows **Starting** while HCR runs `pg_isready`. When it exits zero and the service is still live, the database becomes **Ready** and `migrate` starts. The database stays up after the migration. Stop it with `hcr kill database` when you’re done.

Independent dependencies can start concurrently. Within the service task, commands run in order. Put preparation steps first and the long-running process last: readiness applies to the final executable command.

### Choose one check

Use exactly one of the following mappings under the service task. Pick a check that proves what the dependent actually needs.

| Taskfile entry | Success condition |
| --- | --- |
| `ready: {cmd: 'pg_isready'}` | A probe exits zero in the service’s working directory and environment. Use a command that’s safe to repeat. |
| `ready: {tcp: '127.0.0.1:5432'}` | HCR can connect to the given host and port. An open socket doesn’t guarantee the application can serve requests. |
| `ready: {http: 'http://127.0.0.1:8080/health', status: 204}` | An HTTP or HTTPS GET returns the exact expected status. Redirects aren’t followed. |
| `ready: {log: 'accepting connections'}` | The service’s terminal output still retained by Core contains the literal text. Matching is case-sensitive, not a regular expression. |
| `ready: {started: true}` | Core reports the process is live. This does not test the application. |

`interval` is the delay between unsuccessful checks (default `1s`). `timeout` is the total readiness budget (default `30s`). Both must be positive durations such as `250ms`, `5s` or `2m`. `status` is only valid with `http`; it defaults to `200` and must be an integer from `100` to `599`.

### Reuse and failures

- **Already running:** HCR reuses a live service with the same name in the same project and checks it again. Restart it explicitly to pick up a changed command or environment.
- **Simultaneous starts:** one run does the preparation. Other runs that need the service wait for that startup. If it fails, their dependents stay blocked. A new run can retry.
- **Early exit:** a process that exits before readiness fails the check, even with exit code zero.
- **Timeout:** dependents are blocked. HCR stops a newly launched service and retains its output. It does not kill a previously running service that failed a recheck.
- **After startup:** readiness is not continuous monitoring. If the service fails later, HCR doesn’t stop dependents that already started.

A `log` check searches all retained scrollback, not just the short dashboard snapshot. An earlier startup message can still match on reuse, or disappear if enough output has pushed it out of Core’s history. Use `http`, `tcp` or `cmd` if you need to verify that the service responds **now**.

Keep the service in the foreground **inside** its managed terminal. If a command such as `docker compose up -d` starts a process elsewhere, stopping the HCR task won’t stop that process. Keep build caching on a separate build task so Task’s up-to-date checks don’t skip the service itself.

## Dashboard

Run `hcr` with no arguments to open the dashboard. Try the [interactive demo](../#demo) to switch views and inspect example output. In the terminal, the selected card’s footer shows the task name, directory, description and available actions.

### Views

| View | Cards shown |
| --- | --- |
| **All** | The current project first, active work from other local projects and connected machines, plus idle and finished tasks from registered remote projects. |
| **Project** | All tasks in the current local project, including idle tasks and finished dependencies. |
| **This PC** | Running and pending tasks across local projects, including the current project. |
| **Remote** | Core machines and connection states, active remote tasks and tasks from registered paths, grouped by machine and project. |

The current project is the directory where you opened `hcr`, or the directory selected with `-d`. Moving the selection to another project doesn’t change it. **This PC** and **Remote** work even in directories without a Taskfile.

### Machine availability

In **Remote**, the Machines list shows how many hosts are connected. Each available host shows running and pending counts or **Idle**. **Unreachable** means Core can’t reach the host. **Progress unavailable** means the machine is connected but HCR couldn’t read all task progress. **All** summarizes these issues next to the live count.

Use `PgUp` and `PgDn` to page through up to five machines at a time. Shorter terminals may show fewer. Paging leaves the task list and selection in place. If your build lacks the machine list, check `hcr --version` and [update HCR](#installation).

An unregistered remote project disappears when its last active task finishes. [Register its path](#register-a-remote-project) to keep its cards while the machine is connected. Disconnecting hides the machine’s tasks, not its registration, and doesn’t stop the remote processes.

### Filter task cards

In **All**, press `m`, type `mini` and press `Enter`. Next press `p`, type `/srv/api` and press `Enter`. Now press `/`, type `payments` and press `Enter` to find tasks whose name or description mentions payments in that project. Use `local` for this PC instead of a remote name.

Filters combine, ignore case and match parts of the text. Cards update as you type. The machine filter also narrows the Machines list. Filters stay in effect when you switch views.

- `Enter` keeps the edit. `Esc` while typing restores the previous filter.
- `Ctrl+U` clears the query you’re editing. Press `Enter` to remove just that filter.
- `Esc` on the cards clears **all** filters.

### Keyboard shortcuts

Keys are case-sensitive. Uppercase shortcuts use Shift.

| Key | Action |
| --- | --- |
| `Tab` / `Shift+Tab` | Cycle forward or backward through views. |
| `PgUp` / `PgDn` | Page through machines in Remote. |
| Arrow keys or `h` `j` `k` `l` | Move between task cards. |
| `/` on cards | Filter by task name or description. |
| `m` / `p` | Filter by machine / project path. |
| `Esc` on cards | Clear all filters. |
| `s` | Start a task in the current project or a registered remote project, stop a live task or cancel a waiting run. |
| `R` | Restart a task in the current project or an active remote primary task. |
| `Enter` / `Esc` | Open the selected task’s logs / return to cards. `Enter` also closes logs. |
| `a` / `Ctrl+]` | Attach to a live terminal from cards or logs / detach and return. |
| `↑` `↓` or `k` `j` | Scroll logs. Scrolling up pauses live updates only when there’s earlier output to show. |
| `g` or `Home` | Jump to the top of the log. |
| `/` in logs | Search output and pause following. |
| `n` / `N` | Jump to the next / previous log match. |
| `G` or `End` | Clear the search and resume following live output. |
| `d` | Review and confirm stopping the current project in All or Project. |
| `c` | Clear the selected local task’s finished history from cards or logs. |
| `C` | Confirm clearing the current project’s finished history in All or Project. |
| `?` | Show keyboard shortcuts from cards or logs. Scroll with `↑` / `↓` and close with `Esc` or `?`. |
| `r` | Refresh the dashboard or reconnect to Core. |
| `q` or `Ctrl+C` | Quit the dashboard and leave managed tasks running. When attached, use `Ctrl+]` first. |

> **Project-wide shortcuts:** `d` and `C` target the project where you opened HCR, even when another local project’s card is selected. They’re disabled in **This PC** and **Remote**, when filters are applied or when a remote card is selected. In **All** or **Project**, clear filters and select a current-project card. Check the path, then press `Enter` to confirm or `Esc` to cancel.

### Reading a card

When Core supplies timestamps, `up` shows how long a live command has been running and `duration` shows how long a finished command took. The terminal address identifies the instance. Use the footer for the selected task’s full path, description and status details.

| State | Meaning |
| --- | --- |
| Not started | No retained run result for this task in the current project or a registered remote project. |
| Waiting | A dependency, child task or shared startup is still in progress. |
| Starting / Stopping | A transition is in progress. HCR ignores duplicate actions until Core confirms it. |
| Running | The command has a live terminal. |
| Ready | The service passed its startup check and is still running. |
| Completed | The task finished successfully. |
| Up to date | Task skipped the commands. The log shows the skip message rather than old output, unless the message was silenced. |
| Failed / Timed out | A command failed, startup ended early or a readiness check exceeded its timeout. Inspect the logs for details. |
| Blocked | A dependency failed, so this task couldn’t start. Inspect the dependency named in the footer. |
| Stopped | The task was stopped or its pending run was cancelled. |
| Stale | HCR lost contact with Core. The card shows the last known state, not a confirmed exit. |

Core events update cards automatically, including changes made in another shell. While disconnected, HCR disables task actions until it reconnects and reloads state. If the server is down, run `hc server start` in another shell.

## Logs and attachment

### Read logs from the shell

`hcr logs` prints a run’s retained output in command order without attaching. Use a local task name, select another local project with `-d`, or supply a terminal address from [`hcr ls`](#inspect-active-runs). For a remote task, include the machine prefix.

```sh
hcr logs check                       # Retained output, even after check exits
hcr logs -d ../web serve --tail 20   # Last 20 lines across commands
hcr logs t7 --follow                 # History first, then new output
hcr logs mini/t7 --tail 0 -f         # Only new output from this remote run
```

`--tail N` takes a nonnegative line count and limits only the initial output, not each command separately. Without it you get all retained lines. `-f` or `--follow` follows the selected run across command changes until it ends, not a later restart. Press `Ctrl+C` to stop following **without stopping the task**.

### Search dashboard logs

**Use logs to observe.** Select a task and press `Enter`. The output view lists commands in execution order with terminal addresses, output and results. Live commands stream colors and progress updates without taking keyboard control. Scroll up to pause the view while the command continues. Press `G` to follow live output again.

Press `/`, type a phrase and press `Enter` to pause on a match. Search is literal and case-insensitive. The counter shows your position; `n` and `N` cycle forward and backward. Press `G` or `End` to clear the search and resume live output. `Esc` while editing cancels the edit; `Esc` in the log view returns to cards.

Earlier output stays visible between commands and while a parent waits for another task. Finished commands use Core’s plain-text history. If streaming is unavailable, HCR displays text snapshots and retries the stream.

**Attach to interact.** Press `a` on a live task or run `hcr attach serve` locally. For a remote terminal, use its full address, such as `hcr attach mini/t7`. While attached, keystrokes go to the program. Use `Ctrl+]` to detach without terminating it. Pressing `Ctrl+C` may interrupt the program.

### How much output is retained?

Dashboard text snapshots include the current terminal screen and up to 100 lines of history. `hcr logs` and `ready.log` checks read **all scrollback still retained by Core**. HCR keeps references to at most 64 recent commands per task, subject to Core’s storage and document limits. Older runs without command metadata may only show the last terminal. For permanent logs, configure the application to write them separately.

Overlapping runs get separate cards while active. Once they finish, the dashboard shows the one that finished last. If a failing parallel command causes Task to cancel its siblings, the final result shows the triggering failure. With `ignore_error: true`, a nonzero exit is marked as ignored in the log; the overall task can still complete successfully.

Task’s `silent` and secret masking settings affect command announcements. They don’t redact sensitive values printed by the program itself.

## History and cleanup

Without `--on`, the commands below affect only your local Core session. Dashboard project shortcuts stay local too. For [remote shutdown and cleanup](#remote-shutdown-and-cleanup), the confirmation rules differ.

| Command | Scope and confirmation |
| --- | --- |
| `hcr clean-history build` | Immediately remove finished results and logs for `build` in this project, like the dashboard’s `c` shortcut. |
| `hcr clean-history` | Confirm clearing the current project’s finished history. Use `-d DIR` to select another project. |
| `hcr clean-history --all` | Confirm clearing finished history across all local projects. Don’t supply a task name or `-d`. |
| `hcr kill-all` | Preview local runs and confirm stopping them. Keep history. No prompt if there’s nothing to stop. |
| `hcr kill-all --clean` | One confirmation covers stopping all local runs and clearing history, including previously finished runs. Still asks if only cleanup remains. |

`clean-history` never stops processes. It preserves active tasks and ongoing runs. Clearing one task leaves results for other tasks in the run intact. Cleared cards return to **Not started**. Task’s `.task` fingerprint cache is separate, so the next run may still be **Up to date**.

### Confirmations in scripts

For **local shutdown and cleanup** prompts, type `y` or `yes` to approve. Pressing `Enter` alone cancels. If confirmation is needed and standard input or output is redirected, or input ends before an answer, HCR returns an error. Don’t pipe an answer into the command. Pass `-y` or `--yes` explicitly **only for the action you intend**:

```sh
hcr clean-history -d ./web --yes    # Clear one project’s finished history
hcr kill-all -y                     # Stop all local runs, keeping history
```

`TASK_ASSUME_YES` applies to Task prompts, not HCR confirmations. The CLI flag can also start an installed Core, but it never approves installing Core or bypasses dashboard confirmations.

**Remote `kill-all` reads one line from standard input**, including redirected input. An empty input stream can leave the runs untouched with a successful exit code. Check `hcr ls` to verify the result. Keep unrelated input out of the prompt.

## Shell completion

Completion reads the current directory’s Taskfile without starting Core. For Zsh, add this after `compinit` in `~/.zshrc`, or run it in the current shell:

```zsh
source <(hcr --completion zsh)
```

If completion isn’t initialized yet, run `autoload -Uz compinit && compinit` first. For Bash with bash-completion enabled, use:

```bash
source <(hcr --completion bash)
```

Type `hcr ` with a trailing space and press `Tab` twice to see public tasks. In a project with namespaced tasks, try `hcr go` followed by `Tab` twice to narrow the list to names like `go:build` and `go:run`.

## Diagnostics

Run `hcr doctor` from the directory you want to check. It reports the HCR version and remote protocol, validates the local Taskfile if present, checks the Core socket and tests compatibility with registered Core machines. It doesn’t install or start Core, submit a task or require a Taskfile.

```sh
hcr doctor              # Check this directory, local Core and all Core machines
hcr doctor --on mini    # Keep local checks, test only mini remotely
```

A failed check returns a nonzero exit code. A missing local Taskfile is optional; an invalid one is a failure. `--on` checks the remote HCR executable and its Core session, **not** the contents of a remote project. Use [`hcr project add`](#register-a-remote-project) to discover tasks in a specific remote directory.

## Troubleshooting

### The dashboard is empty

Switch to **All** and press `Esc` on the cards to clear filters. Check `hcr --list-all` in the directory containing your Taskfile. Internal tasks aren’t listed. From a different directory, use `hcr -d /path/to/project`. If a service was started in the foreground, it won’t appear in `hcr ls` or the dashboard.

### I can’t find a detached run

Check `hcr ls` first. If the command has exited, run `hcr logs TASK` or inspect its card from the project directory. Compare the socket paths reported by `hcr doctor` in both shells. `HC_SESSION` defaults to `default`; `HC_SOCKET` overrides the socket setting in Core’s `config.toml`. If the intended server is stopped, run `hc server start`.

### I can’t see a remote task

Check `hc machine ls` and `hcr doctor --on mini`, substituting your machine name. A connection loss can hide a running task. Once the machine reconnects, check `hcr ls` before submitting again.

- **Incompatible or missing HCR:** update both builds and check the remote Core server’s `PATH`, not just your interactive shell’s.
- **Different Core session:** check `HC_SOCKET` and `HC_SESSION` on the remote machine.
- **Missing idle tasks or partial results:** check `hcr project ls --on mini`. Confirm the listed path still contains a readable Taskfile with public tasks. If the project moved, remove the old registration and [add the new path](#register-a-remote-project).

### My dependent task never starts

Open the dependency’s logs. A long-running dependency without `ready` must finish before the next task can start. For **Timed out** or **Blocked**, inspect the detail on the service and its dependent. An HTTP timeout can show the last response, such as `got 503, expected 204`. A TCP timeout can identify the address and connection error. A reused service can still be **Running** after a failed recheck.

Check the address, port and expected status on the machine running the service. Run a command probe from the service’s working directory and environment. For a log probe, check `hcr logs TASK` for the exact text, including case. After fixing the check, start the dependent again.
