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

HCR reserves names such as `ls`, `attach`, `kill`, `restart`, `down`, `kill-all` and `clean-history` for managing runs. Use `hcr run down` to call a Taskfile task literally named `down`. `hcr up` is an ordinary task invocation.

## Detached runs

Use a foreground run when your shell needs the result of a command. Use a managed run when you want to close the terminal, switch projects or return to an interactive process later.

| Invocation | What happens |
| --- | --- |
| `hcr build` | Runs in your terminal and waits for success or failure. No Core required. |
| `hcr build --detach` | Submits a managed run to Core and returns immediately after submission. |
| `hcr --on mini -d /srv/api serve --detach` | Submits `serve` to Core on the [remote machine](#remote-machines) named `mini`. |
| `hcr` | Opens the dashboard. Starting a task here also creates a managed run. |

Pass `--detach` with an explicit task name, not with a lifecycle command like `restart`. The detached command prints a run name and the coordinator’s terminal address.

**A successful submission is not a successful build.** Dependencies, checks and commands may still be pending. Use `hcr ls` for active work and open the project dashboard for final results. For a script that must fail when an ordinary build fails, use the foreground form.

### What stays running?

A coordinator reads the Taskfile once per run and tracks progress. Core owns the command terminals. Closing your shell or pressing `q` in the dashboard leaves them running. Editing the Taskfile affects future runs, not one already in progress. This does not turn a command into an automatically restarting system service.

The dashboard includes HCR-managed tasks in your local Core session and active tasks on connected machines. A foreground `hcr build`, an unrelated process or a terminal you opened directly in Core won’t appear as an HCR task.

### Running more than one project

Suppose both `storefront` and `payments` have a task named `serve`. From their parent directory:

```sh
hcr -d storefront serve --detach
hcr -d payments serve --detach
hcr ls
```

`hcr ls` shows the project directory, task name, terminal address and state for each running or pending task on this PC and connected machines. Use the directory to target a project, or an address to target a particular active instance. Finished jobs disappear from `ls`. Open the project dashboard on the machine that ran the job to see retained results.

## Remote machines

Run `hcr` on your computer to manage tasks on machines connected to your Herdr Core session. You’ll also see active HCR tasks started directly on a connected machine. Try [disconnecting and reconnecting a laptop](../#targets) in the demo to see how remote tasks keep running.

### Connect a machine

Install HCR on both computers. Check that `hcr --help` lists `--on` on each one. Make sure the remote Core server can find `hcr` on its `PATH`. The project, Taskfile and dependencies must already be on the remote machine.

HCR uses machines registered through Herdr Desktop or the Core CLI. If you can already SSH to a host called `mac-mini`, register it locally under the name `mini`. Skip the first command if it’s already registered.

```sh
hc machine add mac-mini --name mini
hc machine ls
```

Look for **connected** next to `mini`. Use the name from `hc machine ls` in HCR commands.

### Launch from your local terminal

Suppose the Taskfile on `mini` defines a task called `serve` in `/srv/api`. To try the [sample Taskfile](#sample-taskfile) instead, save it on that machine and substitute its directory for `/srv/api`.

```sh
hcr --on mini -d /srv/api serve --detach
hcr ls
```

- **Choose the project** with `-d`. An absolute path refers to the remote filesystem. A relative path starts at the remote user’s home directory, which is also the default if you omit `-d`.
- **Launch with `--detach`.** Core invokes HCR on `mini` with your explicit arguments. That copy of HCR uses its own Core session, Taskfile, environment and ready services. HCR doesn’t sync files, install dependencies or forward your local environment.
- **Check the run** with `hcr ls`. The submission receipt identifies the coordinator and confirms that Core accepted the run. The task can still fail. Look in the **TERMINAL** column for the task’s live address. If submission times out or the connection drops, check for the run before submitting it again.

For example, the same task can run on two machines with the same terminal number. The prefix tells you which one you’ll control.

```text
PROJECT          TASK     TERMINAL  STATE
"/srv/api"       "serve"  t7        Ready
"/srv/api"       "serve"  mini/t7   Ready
```

### Control a remote run

Open the [dashboard](#dashboard) locally and switch to **Remote**. Select a task and press `Enter` for logs or `a` to attach to a live terminal. Press `s` on a card to stop the task. For a waiting parent, this cancels the entire run.

From the command line, use the full address from `hcr ls`. Replace the addresses below with your own.

```sh
hcr attach mini/t7   # Press Ctrl+] to detach
hcr restart mini/t7
hcr ls               # Look up the replacement terminal
hcr kill mini/t12
```

You can also restart by name with `hcr restart --on mini -d /srv/api serve`. Leave off `--detach` for restarts.

Use `R` or restart by address for an active primary task, even while it waits for a dependency. These shortcuts read the project’s default Taskfile and use the task’s current defaults. They can’t restart a secondary parallel instance. To supply the original variables or arguments again, stop the task and launch it with those values.

**Only managed launches and named restarts use `--on`.** Run `hcr ls` locally for all machines. Use a qualified address for `attach` and `kill`. Foreground runs, Taskfile inspection, `down`, `kill-all` and history cleanup stay on the machine where you run the command.

## Controlling tasks

Commands that take a task name resolve it in the selected directory. `attach` and `kill` also accept active terminal addresses. For [remote runs](#control-a-remote-run), include the machine prefix. In these examples, replace `t7` with the address from your own `hcr ls` output.

| Command | Scope and effect |
| --- | --- |
| `hcr attach serve` | Open the local service’s live terminal. Detach with `Ctrl+]`. |
| `hcr attach t7` | Attach to a specific active terminal, even in another project. |
| `hcr kill serve` | Stop the local task or cancel its pending run. |
| `hcr kill t7` | Stop the identified command or cancel a waiting run by its coordinator address. |
| `hcr restart serve` | Stop the local task if active and submit a fresh managed run. No `--detach` needed. |
| `hcr -d storefront down` | Stop active tasks and pending startup in `storefront` without confirmation. |
| `hcr kill-all` | Preview HCR work across all local projects in this Core session. Confirm with `y` or `yes` to stop it. |

If a local task is literally named `t7`, the task name takes precedence over the address. Use the dashboard to select the exact card, or target the address from a directory without that task. If a local task is named `mini/t7` and a remote terminal has that address, HCR rejects the ambiguous request.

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
| `ready: {log: 'accepting connections'}` | Recent terminal output contains the literal text. Matching is case-sensitive, not a regular expression. |
| `ready: {started: true}` | Core reports the process is live. This does not test the application. |

`interval` is the delay between unsuccessful checks (default `1s`). `timeout` is the total readiness budget (default `30s`). Both must be positive durations such as `250ms`, `5s` or `2m`. `status` is only valid with `http`; it defaults to `200` and must be an integer from `100` to `599`.

### Reuse and failures

- **Already running:** HCR reuses a live service with the same name in the same project and checks it again. Restart it explicitly to pick up a changed command or environment.
- **Simultaneous starts:** one run does the preparation. Other runs that need the service wait for that startup. If it fails, their dependents stay blocked. A new run can retry.
- **Early exit:** a process that exits before readiness fails the check, even with exit code zero.
- **Timeout:** dependents are blocked. HCR stops a newly launched service and retains its output. It does not kill a previously running service that failed a recheck.
- **After startup:** readiness is not continuous monitoring. If the service fails later, HCR doesn’t stop dependents that already started.

Keep the service in the foreground **inside** its managed terminal. If a command such as `docker compose up -d` starts a process elsewhere, stopping the HCR task won’t stop that process. Keep build caching on a separate build task so Task’s up-to-date checks don’t skip the service itself.

## Dashboard

Run `hcr` with no arguments to open the dashboard. Try the [interactive demo](../#demo) to switch views and inspect example output. In the terminal, the selected card’s footer shows the task name, directory, description and available actions.

### Views

| View | Cards shown |
| --- | --- |
| **All** | The current project first, then running and pending work from other local projects and connected machines. |
| **Project** | All tasks in the current local project, including idle tasks and finished dependencies. |
| **This PC** | Running and pending tasks across local projects, including the current project. |
| **Remote** | Registered machines and their connection states, followed by running and pending tasks grouped by machine and project. |

The current project is the directory where you opened `hcr`, or the directory selected with `-d`. Moving the selection to another project doesn’t change it. **This PC** and **Remote** work even in directories without a Taskfile.

### Machine availability

In **Remote**, the Machines list shows how many hosts are connected. Each available host shows running and pending counts or **Idle**. **Unreachable** means Core can’t reach the host. **Progress unavailable** means the machine is connected but HCR couldn’t read all task progress. **All** summarizes these issues next to the live count.

Use `PgUp` and `PgDn` to page through up to five machines at a time. Shorter terminals may show fewer. Paging leaves the task list and selection in place. If your build lacks the machine list, check `hcr --version` and [update HCR](#installation).

HCR doesn’t scan remote directories for Taskfiles. A remote project disappears when its last active task finishes or the machine disconnects. To see finished runs and their logs, open `hcr` in that project on the machine that ran them.

### Keyboard shortcuts

Keys are case-sensitive. Uppercase shortcuts use Shift.

| Key | Action |
| --- | --- |
| `Tab` / `Shift+Tab` | Cycle forward or backward through views. |
| `PgUp` / `PgDn` | Page through machines in Remote. |
| Arrow keys or `h` `j` `k` `l` | Move between task cards. |
| `s` | Start a task in the current project, stop a live task or cancel a waiting run on any connected machine. |
| `R` | Restart a task in the current project or an active remote primary task. |
| `Enter` / `Esc` | Open the selected task’s logs / return to cards. `Enter` also closes logs. |
| `a` / `Ctrl+]` | Attach to a live terminal from cards or logs / detach and return. |
| `↑` `↓` or `k` `j` | Scroll logs. Scrolling up pauses live updates only when there’s earlier output to show. |
| `g` or `Home` | Jump to the top of the log. |
| `G` or `End` | Resume following live output. |
| `d` | Review and confirm stopping the current project in All or Project. |
| `c` | Clear the selected local task’s finished history from cards or logs. |
| `C` | Confirm clearing the current project’s finished history in All or Project. |
| `?` | Show keyboard shortcuts from cards or logs. Scroll with `↑` / `↓` and close with `Esc` or `?`. |
| `r` | Refresh the dashboard or reconnect to Core. |
| `q` or `Ctrl+C` | Quit the dashboard and leave managed tasks running. When attached, use `Ctrl+]` first. |

> **Project-wide shortcuts:** `d` and `C` always target the current project, even when another project’s card is selected. Check the project path, then press `Enter` to confirm or `Esc` to cancel. Both shortcuts are disabled in This PC and Remote. Use `s` for one running task instead.

### Reading a card

| State | Meaning |
| --- | --- |
| Not started | No retained run result for this local task. |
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

**Use logs to observe.** Select a task and press `Enter`. The output view lists commands in execution order with terminal addresses, output and results. Live commands stream colors and progress updates without taking keyboard control. Scroll up to pause the view while the command continues. Press `G` to follow live output again.

Earlier output stays visible between commands and while a parent waits for another task. Finished commands use Core’s plain-text history. If streaming is unavailable, HCR displays text snapshots and retries the stream.

**Attach to interact.** Press `a` on a live task or run `hcr attach serve` locally. For a remote terminal, use its full address, such as `hcr attach mini/t7`. While attached, keystrokes go to the program. Use `Ctrl+]` to detach without terminating it. Pressing `Ctrl+C` may interrupt the program.

### How much output is retained?

HCR reads the current terminal screen and up to 100 lines of history. It keeps references to at most 64 recent commands per task, subject to Core’s storage and document limits. Older runs without command metadata may only show the last terminal. For permanent logs, configure the application to write them separately.

Overlapping runs get separate cards while active. Once they finish, the dashboard shows the one that finished last. If a failing parallel command causes Task to cancel its siblings, the final result shows the triggering failure. With `ignore_error: true`, a nonzero exit is marked as ignored in the log; the overall task can still complete successfully.

Task’s `silent` and secret masking settings affect command announcements. They don’t redact sensitive values printed by the program itself.

## History and cleanup

Cleanup only affects the local Core session. Run these commands on the machine that owns the history. Select the project by changing directories or passing `-d`.

| Command | Effect |
| --- | --- |
| `hcr clean-history build` | Remove the finished result and logs for `build` only. |
| `hcr clean-history` | Clear finished history for the selected project. |
| `hcr clean-history --all` | Clear finished history across all local HCR projects in this session. |
| `hcr kill-all --clean` | Preview and confirm stopping all local managed runs and clearing history, including previously finished runs. |

`hcr clean-history` and the dashboard’s single-task `c` shortcut remove finished history **without confirmation**. The project-wide `C` shortcut asks for confirmation. Clearing history never stops processes. Active tasks and ongoing runs keep their history. Clearing one task leaves results for other tasks in the run intact.

Cleared tasks return to **Not started**. This doesn’t erase Task’s `.task` cache, so the next run may still be **Up to date**. Plain `hcr kill-all` keeps history. With `--clean`, you can confirm cleanup even when nothing is running.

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

## Troubleshooting

### The dashboard is empty

Check `hcr --list-all` in the directory containing your Taskfile. Internal tasks aren’t listed. From a different directory, use `hcr -d /path/to/project`. If a service was started in the foreground, it won’t appear in `hcr ls` or the dashboard.

### I can’t find a detached run

Check `hcr ls` first. If the command has already exited, inspect its card from the project directory. Make sure both shells use the same local Core session. `HC_SESSION` defaults to `default`; `HC_SOCKET` overrides the configured socket path. Compare the path in the disconnected footer with the server you intended to use.

### I can’t see a remote task

Check `hc machine ls` and the **Remote** view. A connection loss can hide a task that’s still running. Once the machine reconnects, run `hcr ls` before retrying. If a launch fails, check the project path on that machine and confirm its Core server can find a compatible `hcr` on its `PATH`. See [Remote machines](#remote-machines).

### My dependent task never starts

Open the dependency’s logs. A long-running dependency without `ready` must finish before the next task can start. If the card says **Timed out**, check the probe against the service’s actual address, port and expected response. Run a command probe from the same working directory as the service. After fixing the check, start the dependent again.
