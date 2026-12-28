const demo = document.querySelector<HTMLElement>('#demo')!;
const element = (selector: string) => demo.querySelector<HTMLElement>(selector)!;
const buttons = (selector: string) => [...demo.querySelectorAll<HTMLButtonElement>(selector)];
const scopes = buttons('.scopes button');
const board = element('#board');
const logs = element('#logs');
const toggle = element('#toggle');
const restart = element('#restart');
const machines = [...demo.querySelectorAll<HTMLElement>('.machine')];
const previous = element('#previous');
const next = element('#next');
const pageSize = 5;
const filters = [...board.querySelectorAll('input')];
const [taskFilter, machineFilter, projectFilter] = filters;
const search = logs.querySelector('input')!;
const output = element('#logs pre');
const back = element('#back');
const clear = element('#clear');
const previousMatch = element('#prev-match');
const nextMatch = element('#next-match');
const follow = element('#follow');

const groups = [...demo.querySelectorAll<HTMLElement>('.group')].map((group, index) => {
  const host = group.dataset.host!;
  const tasks = [...group.querySelectorAll<HTMLButtonElement>('.card')].map(card => ({
    card, host, current: index === 0, path: group.dataset.path!, registered: group.hasAttribute('data-registered'),
    description: card.querySelector('.detail span')!.textContent!,
    elapsed: card.querySelector('.timing')!.textContent!,
    name: card.dataset.name!, initialState: card.dataset.state!,
    initialAddress: card.querySelector('.address')!.textContent!,
  }));
  return { group, tasks };
});
const tasks = groups.flatMap(group => group.tasks);
type Task = typeof tasks[number];
const live = (task: Task) => ['Running', 'Ready'].includes(task.card.dataset.state!);
const address = (task: Task) => task.card.querySelector('.address')!.textContent!;

let scope = 'All';
let selected: Task | undefined = tasks[0];
let page = 0;
let sequence = 12;

function matches(text: string, input: HTMLInputElement) {
  return !input.value || text.toLowerCase().includes(input.value.toLowerCase());
}

function visible(task: Task) {
  if (!matches(task.host || 'local this pc', machineFilter) || !matches(task.path, projectFilter)) return false;
  if (!matches(task.name, taskFilter) && !matches(task.description, taskFilter)) return false;
  switch (scope) {
    case 'Project': return task.current;
    case 'This PC': return !task.host && live(task);
    case 'Remote': return !!task.host && (task.registered || live(task));
    default: return task.current || task.registered || live(task);
  }
}

function renderMachines() {
  const hosts = machines.filter(machine => matches(machine.dataset.host!, machineFilter));
  const issue = hosts.find(machine => machine.classList.contains('issue'));
  element('.header .issue').hidden = scope !== 'All' || !issue;
  element('.header .issue').textContent = issue ? `${issue.dataset.host} unreachable` : '';
  element('#machines').hidden = scope !== 'Remote' || !hosts.length;
  if (scope !== 'Remote') return;
  const start = page * pageSize;
  const end = Math.min(start + pageSize, hosts.length);
  const connected = hosts.filter(machine => !machine.classList.contains('issue')).length;
  element('#machines .line .muted').textContent = `${connected} of ${hosts.length} connected`;
  element('.paging').hidden = hosts.length <= pageSize;
  previous.setAttribute('aria-disabled', String(page === 0));
  next.setAttribute('aria-disabled', String(end === hosts.length));
  element('.paging span').textContent = `${start + 1}–${end}/${hosts.length}`;
  for (const machine of machines) machine.hidden = true;
  hosts.slice(start, end).forEach(machine => {
    machine.hidden = false;
    if (machine.classList.contains('issue')) return;
    const count = tasks.filter(task => task.host === machine.dataset.host && live(task)).length;
    machine.querySelector('.muted')!.textContent = count ? `${count} running` : 'Idle';
  });
}

function render() {
  board.classList.toggle('this-pc', scope === 'This PC');
  const shown = tasks.filter(visible);
  if (!selected || !shown.includes(selected)) selected = shown[0];
  clear.hidden = !filters.some(input => input.value);
  for (const button of scopes) button.setAttribute('aria-pressed', String(button.textContent === scope));
  element('#location').textContent = scope === 'Remote' ? 'Remote machines' : tasks[0].path;
  element('#total').textContent = `${shown.filter(live).length} live`;
  renderMachines();
  for (const { group, tasks } of groups) {
    const cards = tasks.filter(task => shown.includes(task));
    group.hidden = !cards.length;
    const count = cards.filter(live).length;
    group.querySelector('.count')!.textContent = count ? `${count} running` : '';
    for (const task of tasks) {
      task.card.hidden = !shown.includes(task);
      task.card.classList.toggle('selected', selected === task);
    }
  }
  element('#empty').hidden = !!selected;
  element('#empty').textContent = clear.hidden ? 'No running or pending tasks on this PC.' : 'No tasks match these filters in this view.';
  element('.controls').hidden = !selected;
  if (selected) {
    restart.hidden = !selected.current && !(selected.host && live(selected));
    toggle.querySelector('span')!.textContent = `${live(selected) ? 'Stop' : 'Start'} ${selected.name}`;
  }
}

function setTask(task: Task, state: string, id: string) {
  task.card.dataset.state = state;
  task.card.querySelector('.status')!.textContent = state;
  task.card.querySelector('.address')!.textContent = id;
  task.card.querySelector('.timing')!.textContent = `${live(task) ? 'up' : 'duration'} ${task.elapsed}`;
}

function change(task: Task, stop: boolean) {
  if (stop) {
    setTask(task, 'Stopped', address(task));
  } else {
    const id = `${task.host ? task.host + '/' : ''}t${sequence++}`;
    const state = task.initialState;
    setTask(task, state, state === 'Up to date' ? '' : id);
  }
  const focused = document.activeElement === task.card;
  showBoard();
  if (task.card.hidden && focused) {
    (selected?.card ?? element('.scopes [aria-pressed=true]')).focus();
  }
}

function showBoard() {
  board.hidden = false;
  logs.hidden = true;
  render();
}

let logText = '';
let offsets: number[] = [];
let match = 0;

function showMatch(delta: number) {
  match = (match + delta + offsets.length) % offsets.length;
  const start = offsets[match];
  const end = start + search.value.length;
  const mark = document.createElement('mark');
  mark.textContent = logText.slice(start, end);
  output.replaceChildren(logText.slice(0, start), mark, logText.slice(end));
  element('#matches').textContent = `${match + 1}/${offsets.length}`;
}

function searchLogs() {
  const query = search.value.toLowerCase();
  offsets = [];
  if (query) {
    const text = logText.toLowerCase();
    for (let i = text.indexOf(query); i !== -1; i = text.indexOf(query, i + query.length)) offsets.push(i);
  }
  previousMatch.hidden = nextMatch.hidden = offsets.length < 2;
  follow.hidden = !query;
  if (offsets.length) {
    match = 0;
    return showMatch(0);
  }
  element('#matches').textContent = query ? 'No matches' : '';
  if (query || !selected || !live(selected)) {
    output.textContent = logText;
    return;
  }
  const lastLine = logText.lastIndexOf('\n') + 1;
  const status = document.createElement('span');
  status.textContent = logText.slice(lastLine);
  output.replaceChildren(logText.slice(0, lastLine), status);
}

previousMatch.addEventListener('click', () => showMatch(-1));
nextMatch.addEventListener('click', () => showMatch(1));
follow.addEventListener('click', () => {
  search.value = '';
  searchLogs();
  back.focus();
});

function clearFilters() {
  for (const input of filters) input.value = '';
  page = 0;
}
clear.addEventListener('click', () => {
  clearFilters();
  render();
  selected?.card.focus();
});

for (const input of [...filters, search]) {
  let original = '';
  let originalTask: Task | undefined;
  input.addEventListener('focus', () => {
    original = input.value;
    originalTask = selected;
  });
  function update() {
    if (input === search) return searchLogs();
    if (input === machineFilter) page = 0;
    render();
  }
  input.addEventListener('input', update);
  input.addEventListener('keydown', event => {
    if (event.ctrlKey && event.key === 'u') {
      event.preventDefault();
      input.value = '';
      update();
    }
    if (event.key !== 'Escape' && event.key !== 'Enter') return;
    event.preventDefault();
    if (event.key === 'Escape') {
      input.value = original;
      selected = originalTask;
      update();
    }
    if (input === search) back.focus();
    else (selected?.card ?? clear).focus();
  });
}

for (const button of scopes) button.addEventListener('click', () => {
  scope = button.textContent!;
  render();
});

for (const task of tasks) {
  task.card.addEventListener('focus', () => {
    selected = task;
    render();
  });
  task.card.addEventListener('click', () => {
    selected = task;
    board.hidden = true;
    logs.hidden = false;
    element('.header .issue').hidden = true;
    element('#location').textContent = [task.host, task.path].filter(Boolean).join(' · ');
    element('#total').textContent = task.card.dataset.state!;
    element('#logs p').textContent = [task.name, address(task)].filter(Boolean).join(' · ');
    logText = task.card.dataset.log! + (task.card.dataset.state === 'Stopped' ? '\n\nStopped' : '');
    search.value = '';
    searchLogs();
    back.focus();
    element('.window').scrollIntoView({ block: 'nearest', behavior: 'instant' });
  });
}
back.addEventListener('click', () => {
  showBoard();
  selected?.card.focus();
});
toggle.addEventListener('click', () => {
  if (selected) change(selected, live(selected));
});
restart.addEventListener('click', () => {
  if (selected && !restart.hidden) change(selected, false);
});
function pageMachines(direction: number) {
  if (element('.paging').hidden) return;
  const last = Math.ceil(machines.length / pageSize) - 1;
  page = Math.max(0, Math.min(last, page + direction));
  renderMachines();
}
previous.addEventListener('click', () => pageMachines(-1));
next.addEventListener('click', () => pageMachines(1));

function reset() {
  clearFilters();
  for (const task of tasks) setTask(task, task.initialState, task.initialAddress);
  selected = tasks[0];
  scope = 'All';
  sequence = 12;
  showBoard();
}
element('#reset').addEventListener('click', reset);

element('.terminal').addEventListener('keydown', event => {
  if (event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey || event.altKey) return;
  const field = logs.hidden ? filters[['/', 'm', 'p'].indexOf(event.key)] : event.key === '/' ? search : undefined;
  if (field) {
    event.preventDefault();
    field.focus();
    return;
  }
  if (!logs.hidden) {
    if (event.key === 'Escape') back.click();
    if (offsets.length && (event.key === 'n' || event.key === 'N')) showMatch(event.key === 'n' ? 1 : -1);
    if (event.key === 'G' || event.key === 'End') {
      event.preventDefault();
      follow.click();
    }
    return;
  }
  if (event.key === 'Escape' && !clear.hidden) return clear.click();
  if (scope === 'Remote' && ['PageUp', 'PageDown'].includes(event.key)) {
    event.preventDefault();
    (event.key === 'PageUp' ? previous : next).click();
  }
  if (!selected) return;
  if (!event.repeat && event.key === 's') return toggle.click();
  if (!event.repeat && event.key === 'R') return restart.click();
  if (event.target !== selected.card) return;
  const arrows: Record<string, string> = { h: 'ArrowLeft', j: 'ArrowDown', k: 'ArrowUp', l: 'ArrowRight' };
  const key = arrows[event.key] ?? event.key;
  if (!key.startsWith('Arrow')) return;
  event.preventDefault();
  const current = selected.card;
  const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
  const axis = horizontal ? 'offsetLeft' : 'offsetTop';
  const direction = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1;
  const candidates = tasks.filter(visible).map(task => task.card).filter(card =>
    (!horizontal || card.offsetTop === current.offsetTop) && (card[axis] - current[axis]) * direction > 0
  );
  const rowDistance = (card: HTMLElement) => Math.abs(card.offsetTop - current.offsetTop);
  const columnDistance = (card: HTMLElement) => Math.abs(card.offsetLeft - current.offsetLeft);
  candidates.sort((a, b) => rowDistance(a) - rowDistance(b) || columnDistance(a) - columnDistance(b));
  candidates[0]?.focus();
});

reset();

export {};
