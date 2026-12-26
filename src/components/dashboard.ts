const demo = document.querySelector<HTMLElement>('#demo')!;
const element = (selector: string) => demo.querySelector<HTMLElement>(selector)!;
const buttons = (selector: string) => [...demo.querySelectorAll<HTMLButtonElement>(selector)];
const scopes = buttons('.scopes button');
const hosts = buttons('.hosts button');
const board = element('#board');
const logs = element('#logs');
const toggle = element('#toggle');
const restart = element('#restart');
const machines = [...demo.querySelectorAll<HTMLElement>('.machine')];
const previous = element('#previous');
const next = element('#next');
const pageSize = 5;
const result = element('#result span');
const showTask = element('#result button');

const groups = [...demo.querySelectorAll<HTMLElement>('.group')].map((group, index) => {
  const host = group.dataset.host!;
  const tasks = [...group.querySelectorAll<HTMLButtonElement>('.card')].map(card => ({
    card, host, current: index === 0, path: group.dataset.path!,
    name: card.dataset.name!, initialState: card.dataset.state!,
    initialAddress: card.querySelector('.address')!.textContent!,
  }));
  return { group, tasks };
});
const tasks = groups.flatMap(group => group.tasks);
type Task = typeof tasks[number];
const live = (task: Task) => ['Running', 'Ready'].includes(task.card.dataset.state!);
const address = (task: Task) => task.card.querySelector('.address')!.textContent!;
const service = (host: string) => tasks.find(task => task.host === host && task.name === 'serve')!;

let scope = 'All';
let selected: Task | undefined = tasks[0];
let target = service('studio');
let page = 0;
let sequence = 12;

function visible(task: Task) {
  switch (scope) {
    case 'Project': return task.current;
    case 'This PC': return !task.host && live(task);
    case 'Remote': return !!task.host && live(task);
    default: return task.current || live(task);
  }
}

function renderMachines() {
  element('#machines').hidden = scope !== 'Remote';
  const start = page * pageSize;
  const end = Math.min(start + pageSize, machines.length);
  previous.setAttribute('aria-disabled', String(page === 0));
  next.setAttribute('aria-disabled', String(end === machines.length));
  element('.paging span').textContent = `${start + 1}–${end}/${machines.length}`;
  machines.forEach((machine, i) => {
    machine.hidden = i < start || i >= end;
    if (machine.classList.contains('issue')) return;
    const count = tasks.filter(task => task.host === machine.dataset.host && live(task)).length;
    machine.querySelector('.muted')!.textContent = count ? `${count} running` : 'Idle';
  });
}

function renderMap() {
  for (const host of hosts) {
    const task = service(host.dataset.host!);
    host.setAttribute('aria-pressed', String(target === task));
    host.querySelector('span')!.textContent = live(task) ? address(task) : task.card.dataset.state!;
  }
  const on = target.host ? ` --on ${target.host}` : '';
  const project = `${on} -d ${target.path}`;
  element('.command code').textContent = live(target)
    ? `hcr restart${project} serve`
    : `hcr${project} serve --detach`;
  element('#launch').textContent = live(target) ? 'Restart in demo' : 'Run in demo';
}

function render() {
  board.classList.toggle('this-pc', scope === 'This PC');
  const shown = tasks.filter(visible);
  if (!selected || !visible(selected)) selected = shown[0];
  for (const button of scopes) button.setAttribute('aria-pressed', String(button.textContent === scope));
  element('#location').textContent = scope === 'Remote' ? 'Remote machines' : tasks[0].path;
  element('.header .issue').hidden = scope !== 'All';
  element('#total').textContent = `${shown.filter(live).length} live`;
  renderMachines();
  for (const { group, tasks } of groups) {
    group.hidden = !tasks.some(visible);
    const count = tasks.filter(live).length;
    group.querySelector('.count')!.textContent = count ? `${count} running` : '';
    for (const task of tasks) {
      task.card.hidden = !visible(task);
      task.card.classList.toggle('selected', selected === task);
    }
  }
  element('#empty').hidden = !!selected;
  element('#empty').textContent = `No running or pending tasks on ${scope === 'Remote' ? 'remote machines' : 'this PC'}.`;
  element('.controls').hidden = !selected;
  if (selected) {
    restart.hidden = !selected.current && !selected.host;
    toggle.querySelector('span')!.textContent = `${live(selected) ? 'Stop' : 'Start'} ${selected.name}`;
  }
  renderMap();
}

function setTask(task: Task, state: string, id: string) {
  task.card.dataset.state = state;
  task.card.querySelector('.status')!.textContent = state;
  task.card.querySelector('.address')!.textContent = id;
}

function change(task: Task, stop: boolean) {
  if (stop) {
    setTask(task, 'Stopped', address(task));
  } else {
    const id = `${task.host ? task.host + '/' : ''}t${sequence++}`;
    const state = task.initialState === 'Not started' ? 'Ready' : task.initialState;
    setTask(task, state, state === 'Up to date' ? '' : id);
  }
  result.textContent = '';
  showTask.hidden = true;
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
    const output = element('#logs pre');
    const text = task.card.dataset.log!;
    if (live(task)) {
      const lastLine = text.lastIndexOf('\n') + 1;
      const status = document.createElement('span');
      status.textContent = text.slice(lastLine);
      output.replaceChildren(text.slice(0, lastLine), status);
    } else {
      output.textContent = text + (task.card.dataset.state === 'Stopped' ? '\n\nStopped' : '');
    }
    element('#back').focus();
    element('.window').scrollIntoView({ block: 'nearest', behavior: 'instant' });
  });
}
element('#back').addEventListener('click', () => {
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
  const last = Math.ceil(machines.length / pageSize) - 1;
  page = Math.max(0, Math.min(last, page + direction));
  renderMachines();
}
previous.addEventListener('click', () => pageMachines(-1));
next.addEventListener('click', () => pageMachines(1));

for (const host of hosts) host.addEventListener('click', () => {
  target = service(host.dataset.host!);
  result.textContent = '';
  showTask.hidden = true;
  renderMap();
});
element('#launch').addEventListener('click', () => {
  selected = target;
  scope = target.host ? 'Remote' : 'This PC';
  page = 0;
  change(target, false);
  result.textContent = `serve · ${address(target)} · Ready`;
  showTask.hidden = false;
});
showTask.addEventListener('click', () => {
  scope = target.host ? 'Remote' : 'This PC';
  selected = target;
  showBoard();
  target.card.focus();
  target.card.scrollIntoView({ block: 'center' });
});

element('#reset').addEventListener('click', () => {
  for (const task of tasks) setTask(task, task.initialState, task.initialAddress);
  selected = tasks[0];
  scope = 'All';
  page = 0;
  sequence = 12;
  target = service('studio');
  result.textContent = '';
  showTask.hidden = true;
  showBoard();
});

element('.terminal').addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (!logs.hidden) {
    if (event.key === 'Escape') element('#back').click();
    return;
  }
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

render();

export {};
