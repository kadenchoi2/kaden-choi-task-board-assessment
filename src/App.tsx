import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  DndContext, DragOverlay, PointerSensor, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent, useDroppable,
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  Activity, ArrowDownUp, Bell, CalendarDays, Check, CheckCircle2, ChevronDown,
  CircleHelp, Clock3, Command, Filter, LayoutGrid, ListTodo, LogOut, MoreHorizontal,
  Plus, Search, Settings2, Sparkles, Trash2, X, AlertCircle, Pencil, LoaderCircle,
} from 'lucide-react'
import { format, isBefore, isToday, addDays, parseISO } from 'date-fns'
import { columns, hasSupabaseConfig, supabase, type Task, type Status, type Priority } from './lib'

const demoTasks: Task[] = [
  { id: 'demo-1', title: 'Map out Q1 product roadmap', description: 'Align milestones with the product and engineering teams.', status: 'todo', priority: 'high', due_date: addDays(new Date(), 2).toISOString().slice(0,10), user_id: 'demo', created_at: new Date().toISOString() },
  { id: 'demo-2', title: 'Audit onboarding experience', description: 'Review friction points and document opportunities.', status: 'todo', priority: 'normal', due_date: null, user_id: 'demo', created_at: new Date().toISOString() },
  { id: 'demo-3', title: 'Prepare customer interview guide', description: 'Draft questions for the next discovery sprint.', status: 'todo', priority: 'low', due_date: addDays(new Date(), 6).toISOString().slice(0,10), user_id: 'demo', created_at: new Date().toISOString() },
  { id: 'demo-4', title: 'Build analytics dashboard', description: 'Create a first pass of the activation and retention views.', status: 'in_progress', priority: 'high', due_date: addDays(new Date(), 1).toISOString().slice(0,10), user_id: 'demo', created_at: new Date().toISOString() },
  { id: 'demo-5', title: 'Refresh component library', description: 'Standardize buttons, inputs, and spacing tokens.', status: 'in_progress', priority: 'normal', due_date: null, user_id: 'demo', created_at: new Date().toISOString() },
  { id: 'demo-6', title: 'Landing page visual review', description: 'Collect final feedback before release.', status: 'in_review', priority: 'normal', due_date: addDays(new Date(), -1).toISOString().slice(0,10), user_id: 'demo', created_at: new Date().toISOString() },
  { id: 'demo-7', title: 'Set up project workspace', description: 'Workspace foundations and shared conventions are in place.', status: 'done', priority: 'low', due_date: null, user_id: 'demo', created_at: new Date().toISOString() },
]

type Notice = { kind: 'error' | 'success'; text: string }

function App() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [userId, setUserId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<Notice | null>(null)
  const [search, setSearch] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [activeTask, setActiveTask] = useState<Task | null>(null)
  const [modalTask, setModalTask] = useState<Task | null | 'new'>(null)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [activeView, setActiveView] = useState<'overview' | 'myTasks'>('overview')
  const demoMode = !hasSupabaseConfig

  const notify = (kind: Notice['kind'], text: string) => {
    setNotice({ kind, text })
    window.setTimeout(() => setNotice(null), 3500)
  }

  const loadTasks = useCallback(async (uid: string) => {
    if (!supabase) return
    const { data, error: queryError } = await supabase.from('tasks').select('*').eq('user_id', uid).order('created_at', { ascending: false })
    if (queryError) throw queryError
    setTasks((data ?? []) as Task[])
  }, [])

  useEffect(() => {
    let alive = true
    async function boot() {
      setLoading(true)
      setError('')
      if (!supabase) {
        setTasks(demoTasks)
        setLoading(false)
        return
      }
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
        if (sessionError) throw sessionError
        let session = sessionData.session
        if (!session) {
          const { data, error: signInError } = await supabase.auth.signInAnonymously()
          if (signInError) throw signInError
          session = data.session
        }
        if (!session?.user) throw new Error('Could not start a guest session. Please refresh and try again.')
        if (!alive) return
        setUserId(session.user.id)
        await loadTasks(session.user.id)
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Something went wrong while loading your workspace.')
      } finally {
        if (alive) setLoading(false)
      }
    }
    void boot()
    return () => { alive = false }
  }, [loadTasks])

  const visibleTasks = useMemo(() => tasks.filter(t => {
    const q = search.trim().toLowerCase()
    const matchesSearch = !q || t.title.toLowerCase().includes(q) || (t.description ?? '').toLowerCase().includes(q)
    const matchesPriority = priorityFilter === 'all' || t.priority === priorityFilter
    return matchesSearch && matchesPriority
  }), [tasks, search, priorityFilter])

  const counts = useMemo(() => ({
    total: tasks.length,
    done: tasks.filter(t => t.status === 'done').length,
    overdue: tasks.filter(t => t.due_date && t.status !== 'done' && isBefore(parseISO(t.due_date), new Date(new Date().toDateString()))).length,
  }), [tasks])
  const completion = counts.total ? Math.round(counts.done / counts.total * 100) : 0

  async function createTask(values: Omit<Task, 'id' | 'user_id' | 'created_at'>) {
    if (demoMode) {
      const task: Task = { ...values, id: crypto.randomUUID(), user_id: 'demo', created_at: new Date().toISOString() }
      setTasks(prev => [task, ...prev]); notify('success', 'Task created in preview mode. Connect Supabase to persist it.')
      return
    }
    if (!supabase || !userId) return
    setSaving(true)
    const { data, error: insertError } = await supabase.from('tasks').insert({ ...values, user_id: userId }).select().single()
    setSaving(false)
    if (insertError) { notify('error', insertError.message); throw insertError }
    setTasks(prev => [data as Task, ...prev]); notify('success', 'Task added to your board.')
  }

  async function updateTask(id: string, patch: Partial<Task>) {
    const before = tasks
    setTasks(prev => prev.map(t => t.id === id ? { ...t, ...patch } : t))
    if (demoMode) { notify('success', 'Task updated in preview mode.'); return }
    if (!supabase || !userId) return
    const { error: updateError } = await supabase.from('tasks').update(patch).eq('id', id).eq('user_id', userId)
    if (updateError) { setTasks(before); notify('error', updateError.message); throw updateError }
  }

  async function deleteTask(id: string) {
    const before = tasks
    setTasks(prev => prev.filter(t => t.id !== id))
    setModalTask(null)
    if (demoMode) { notify('success', 'Task removed from preview.'); return }
    if (!supabase || !userId) return
    const { error: deleteError } = await supabase.from('tasks').delete().eq('id', id).eq('user_id', userId)
    if (deleteError) { setTasks(before); notify('error', deleteError.message); throw deleteError }
    notify('success', 'Task deleted.')
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 7 } }))
  function onDragStart(event: DragStartEvent) {
    setActiveTask(tasks.find(t => t.id === event.active.id) ?? null)
  }
  async function onDragEnd(event: DragEndEvent) {
    setActiveTask(null)
    const { active, over } = event
    if (!over) return
    const task = tasks.find(t => t.id === active.id)
    if (!task) return
    const target = columns.some(c => c.id === over.id)
      ? over.id as Status
      : tasks.find(t => t.id === over.id)?.status
    if (target && target !== task.status) {
      try { await updateTask(task.id, { status: target }) }
      catch { /* rollback and notice handled in updateTask */ }
    }
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
        <div className="brand"><div className="brand-mark"><Command size={19} strokeWidth={2.7}/></div><span>taskflow</span><button className="mobile-close icon-button" onClick={() => setMobileMenu(false)}><X size={18}/></button></div>
        <div className="workspace-switch"><div className="workspace-avatar">S</div><div className="workspace-copy"><strong>Studio workspace</strong><span>Free plan</span></div><ChevronDown size={15}/></div>
        <div className="side-label">WORKSPACE</div>
        <nav className="side-nav">
          <button className={`nav-item ${activeView === 'overview' ? 'active' : ''}`} onClick={() => setActiveView('overview')}><LayoutGrid size={17}/> Overview {activeView === 'overview' && <span className="nav-dot"/>}</button>
          <button className={`nav-item ${activeView === 'myTasks' ? 'active' : ''}`} onClick={() => setActiveView('myTasks')}><ListTodo size={17}/> My tasks {activeView === 'myTasks' && <span className="nav-dot"/>}</button>
          <button className="nav-item"><Activity size={17}/> Activity</button>
        </nav>
        <div className="side-label projects-label">YOUR SPACE <button className="tiny-add"><Plus size={14}/></button></div>
        <div className="project-link"><span className="project-color purple"/>Product launch</div>
        <div className="project-link"><span className="project-color orange"/>Website refresh</div>
        <div className="project-link"><span className="project-color green"/>Operations</div>
        <div className="sidebar-bottom">
          <div className="upgrade-card"><div className="upgrade-icon"><Sparkles size={16}/></div><strong>Make space for great work.</strong><p>Keep every project moving forward, together.</p><button onClick={() => notify('success', 'You are already using the Taskflow workspace.')}>Explore workspace <span>↗</span></button></div>
          <button className="nav-item"><CircleHelp size={17}/> Help & support</button>
          <button className="nav-item"><Settings2 size={17}/> Settings</button>
          <div className="profile-row"><div className="profile-avatar">G</div><div className="profile-copy"><strong>Guest member</strong><span>{demoMode ? 'Preview workspace' : 'Personal workspace'}</span></div><MoreHorizontal size={18}/></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu icon-button" onClick={() => setMobileMenu(true)}><LayoutGrid size={19}/></button>
          <div className="breadcrumbs">Workspace <span>/</span> <strong>Product launch</strong></div>
          <div className="top-actions"><div className="top-date"><CalendarDays size={15}/>{format(new Date(), 'EEE, MMM d')}</div><button className="icon-button notification-button" onClick={() => notify('success', 'You are all caught up.')}><Bell size={18}/><i/></button><div className="top-avatar">G</div></div>
        </header>

        <section className="content">
          <div className="page-heading">
            <div><div className="eyebrow"><span className="eyebrow-dot"/> {activeView === 'overview' ? 'PROJECT OVERVIEW' : 'PERSONAL TASK LIST'}</div><h1>{activeView === 'overview' ? 'Product launch' : 'My tasks'} <span className="title-spark">✳</span></h1><p className="subtitle">{activeView === 'overview' ? 'A clear view of what’s moving, what’s next, and what’s done.' : 'All the tasks in your workspace, organized by status.'}</p></div>
            <button className="primary-button" onClick={() => setModalTask('new')}><Plus size={17}/> Add task</button>
          </div>

          {demoMode && <div className="demo-banner"><Sparkles size={16}/><span><strong>Preview mode</strong> — showing sample tasks. Add your Supabase keys to enable guest accounts and cloud persistence.</span><a href="#setup" onClick={(e) => { e.preventDefault(); notify('success', 'See README.md for Supabase setup instructions.') }}>Setup guide</a></div>}
          {error && <div className="error-banner"><AlertCircle size={17}/><span>{error}</span><button onClick={() => window.location.reload()}>Try again</button></div>}

          <div className="stats-grid">
            <div className="stat-card"><div className="stat-top"><span>Total tasks</span><span className="stat-icon lavender"><ListTodo size={17}/></span></div><div className="stat-value">{loading ? '—' : counts.total}<span className="stat-note">across this project</span></div><div className="stat-foot"><span className="stat-track"><i style={{width: `${Math.min(100, counts.total * 8)}%`}}/></span><span>{counts.total} items</span></div></div>
            <div className="stat-card"><div className="stat-top"><span>Completed</span><span className="stat-icon mint"><CheckCircle2 size={17}/></span></div><div className="stat-value">{loading ? '—' : counts.done}<span className="stat-note">tasks finished</span></div><div className="stat-foot"><span className="stat-track mint-track"><i style={{width: `${completion}%`}}/></span><span>{completion}% done</span></div></div>
            <div className="stat-card"><div className="stat-top"><span>Overdue</span><span className="stat-icon rose"><Clock3 size={17}/></span></div><div className="stat-value">{loading ? '—' : counts.overdue}<span className="stat-note">need attention</span></div><div className="stat-foot"><span className="stat-foot-message">{counts.overdue ? 'A little attention goes a long way.' : 'You’re right on track.'}</span></div></div>
            <div className="stat-card progress-stat"><div className="stat-top"><span>Project progress</span><span className="stat-icon blue"><Activity size={17}/></span></div><div className="progress-number">{loading ? '—' : `${completion}%`}</div><div className="progress-bar"><i style={{width: `${completion}%`}}/></div><div className="progress-caption">Based on completed tasks</div></div>
          </div>

          <div className="board-toolbar"><div className="board-title-wrap"><h2>Project board</h2><span className="task-count">{tasks.length} tasks</span></div><div className="board-tools"><div className="search-box"><Search size={16}/><input aria-label="Search tasks" placeholder="Search tasks..." value={search} onChange={e => setSearch(e.target.value)}/>{search && <button onClick={() => setSearch('')}><X size={14}/></button>}<kbd>⌘ K</kbd></div><div className="filter-wrap"><Filter size={15}/><select aria-label="Filter by priority" value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)}><option value="all">All priorities</option><option value="high">High priority</option><option value="normal">Normal priority</option><option value="low">Low priority</option></select><ChevronDown size={13}/></div><button className="sort-button" onClick={() => setTasks(prev => [...prev].reverse())}><ArrowDownUp size={15}/><span>Sort</span></button></div></div>

          <div className="board-scroll">
            {loading ? <div className="loading-board"><LoaderCircle className="spin" size={24}/><span>Getting your workspace ready...</span></div> :
            <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
              <div className="kanban-board">
                {columns.map(column => {
                  const columnTasks = visibleTasks.filter(t => t.status === column.id)
                  return <BoardColumn key={column.id} column={column} tasks={columnTasks} onAdd={() => setModalTask('new')} onEdit={t => setModalTask(t)} />
                })}
              </div>
              <DragOverlay>{activeTask ? <TaskCard task={activeTask} onEdit={() => {}} overlay/> : null}</DragOverlay>
            </DndContext>}
          </div>
          <div className="board-footer"><span><span className="live-dot"/> All changes saved</span><span>Drag cards to update their status <span className="footer-separator">·</span> <button onClick={() => notify('success', 'Tip: drag any task card into another column to update its status.')}>How it works</button></span></div>
        </section>
      </main>

      {modalTask && <TaskModal task={modalTask === 'new' ? null : modalTask} saving={saving} onClose={() => setModalTask(null)} onSave={async values => { try { if (modalTask === 'new') await createTask(values); else if (modalTask) await updateTask(modalTask.id, values); setModalTask(null) } catch { /* handled */ } }} onDelete={modalTask !== 'new' ? () => void deleteTask(modalTask.id) : undefined}/>}
      {notice && <div className={`toast ${notice.kind}`}><span>{notice.kind === 'success' ? <Check size={16}/> : <AlertCircle size={16}/>}</span>{notice.text}<button onClick={() => setNotice(null)}><X size={15}/></button></div>}
    </div>
  )
}

function BoardColumn({ column, tasks, onAdd, onEdit }: { column: typeof columns[number]; tasks: Task[]; onAdd: () => void; onEdit: (task: Task) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id })
  return <section className={`board-column ${isOver ? 'column-over' : ''}`} ref={setNodeRef}>
    <div className="column-heading"><div className="column-name"><span className="column-indicator" style={{background: column.color}}/>{column.title}<span className="column-count">{tasks.length}</span></div><button className="column-more icon-button" aria-label={`${column.title} options`}><MoreHorizontal size={18}/></button></div>
    <SortableContext items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
      <div className="task-list">
        {tasks.map(task => <SortableTask key={task.id} task={task} onEdit={() => onEdit(task)}/>)}
        {tasks.length === 0 && <div className="empty-column"><div className="empty-icon"><ListTodo size={17}/></div><span>No tasks here yet</span><small>Drop a task or add one</small></div>}
      </div>
    </SortableContext>
    <button className="add-task-inline" onClick={onAdd}><Plus size={15}/> Add task</button>
  </section>
}

function SortableTask({ task, onEdit }: { task: Task; onEdit: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id })
  const style = { transform: CSS.Transform.toString(transform), transition }
  return <div ref={setNodeRef} style={style} {...attributes} {...listeners} className={isDragging ? 'dragging' : ''}><TaskCard task={task} onEdit={onEdit}/></div>
}

function TaskCard({ task, onEdit, overlay = false }: { task: Task; onEdit: () => void; overlay?: boolean }) {
  const due = task.due_date ? parseISO(task.due_date) : null
  const overdue = due && task.status !== 'done' && isBefore(due, new Date(new Date().toDateString()))
  const dueSoon = due && !overdue && task.status !== 'done' && (isToday(due) || isBefore(due, addDays(new Date(), 3)))
  return <article className={`task-card ${overlay ? 'task-overlay' : ''}`} onClick={onEdit}>
    <div className="task-card-top"><span className={`priority-dot ${task.priority}`}/><span className={`priority-label ${task.priority}`}>{task.priority} priority</span><button className="task-more icon-button" onClick={e => { e.stopPropagation(); onEdit() }} aria-label="Edit task"><MoreHorizontal size={17}/></button></div>
    <h3>{task.title}</h3>
    {task.description && <p className="task-description">{task.description}</p>}
    <div className="task-card-bottom">{due ? <span className={`due-date ${overdue ? 'overdue' : dueSoon ? 'due-soon' : ''}`}><CalendarDays size={13}/>{overdue ? 'Overdue · ' : ''}{format(due, 'MMM d')}</span> : <span className="no-due"/>}<div className="assignee-stack"><span className="mini-avatar avatar-violet">G</span></div></div>
  </article>
}

function TaskModal({ task, saving, onClose, onSave, onDelete }: { task: Task | null; saving: boolean; onClose: () => void; onSave: (values: Omit<Task, 'id' | 'user_id' | 'created_at'>) => Promise<void>; onDelete?: () => void }) {
  const [title, setTitle] = useState(task?.title ?? '')
  const [description, setDescription] = useState(task?.description ?? '')
  const [status, setStatus] = useState<Status>(task?.status ?? 'todo')
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'normal')
  const [dueDate, setDueDate] = useState(task?.due_date ?? '')
  const [validation, setValidation] = useState('')
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) { setValidation('Give your task a title to continue.'); return }
    setValidation('')
    await onSave({ title: title.trim(), description: description.trim() || null, status, priority, due_date: dueDate || null })
  }
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><div className="task-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <div className="modal-header"><div><div className="modal-eyebrow">{task ? 'TASK DETAILS' : 'NEW TASK'}</div><h2 id="modal-title">{task ? 'Edit task' : 'Create a task'}</h2></div><button className="icon-button" onClick={onClose}><X size={19}/></button></div>
    <form onSubmit={e => void submit(e)}>
      <label className="form-label">Task name <span>*</span><input autoFocus maxLength={160} placeholder="e.g. Prepare launch presentation" value={title} onChange={e => setTitle(e.target.value)}/></label>
      <label className="form-label">Description <span className="optional">OPTIONAL</span><textarea rows={3} placeholder="Add a little more context..." value={description} onChange={e => setDescription(e.target.value)}/></label>
      <div className="form-two"><label className="form-label">Status<select value={status} onChange={e => setStatus(e.target.value as Status)}>{columns.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label><label className="form-label">Priority<select value={priority} onChange={e => setPriority(e.target.value as Priority)}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></label></div>
      <label className="form-label">Due date <span className="optional">OPTIONAL</span><input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)}/></label>
      {validation && <div className="validation-message">{validation}</div>}
      <div className="modal-actions">{onDelete && <button type="button" className="delete-button" onClick={onDelete}><Trash2 size={15}/> Delete</button>}<div className="modal-action-right"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={saving}>{saving && <LoaderCircle size={15} className="spin"/>}{task ? 'Save changes' : 'Create task'}</button></div></div>
    </form>
  </div></div>
}

export default App
