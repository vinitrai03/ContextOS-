import React, { useState, useEffect } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GlassCard } from '../components/ui/GlassCard';
import { CheckSquare, AlertCircle, Clock, Plus, Bot } from 'lucide-react';
import apiClient from '../services/apiClient';

const TASKS_MOCK = [
  { id: '1', title: 'Prepare project documentation', assignee: 'Priya', status: 'TODO', priority: 'HIGH', isAi: true },
  { id: '2', title: 'Setup PostgreSQL with pgvector', assignee: 'Abhed', status: 'IN_PROGRESS', priority: 'URGENT', isAi: false },
  { id: '3', title: 'Review architecture diagram', assignee: 'Rahul', status: 'IN_REVIEW', priority: 'MEDIUM', isAi: true },
  { id: '4', title: 'Implement WebRTC signaling over STOMP', assignee: 'Vinit', status: 'DONE', priority: 'HIGH', isAi: true },
];

const SortableTaskItem = ({ task }: any) => {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: task.id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className="p-4 bg-surface border border-border rounded-xl cursor-grab active:cursor-grabbing hover:border-foreground/30 transition-all shadow-minimal space-y-3"
    >
      <div className="flex justify-between items-start gap-2">
        <span className="font-semibold text-text-primary text-xs leading-snug">{task.title}</span>
        {task.isAi && (
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-border bg-surface-hover text-text-muted shrink-0">
            AI
          </span>
        )}
      </div>

      <div className="flex items-center justify-between text-xs font-mono text-text-muted pt-2 border-t border-border/50">
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-full border border-border bg-surface-hover flex items-center justify-center font-bold text-[10px] text-text-primary">
            {task.assignee.charAt(0)}
          </div>
          <span className="text-[11px]">{task.assignee}</span>
        </div>
        <span className={`text-[10px] uppercase font-mono ${task.priority === 'URGENT' ? 'text-status-error' : 'text-text-muted'}`}>
          {task.priority}
        </span>
      </div>
    </div>
  );
};

export const TasksPage: React.FC = () => {
  const [tasks, setTasks] = useState<any[]>(TASKS_MOCK);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchTasks = async () => {
      try {
        const res = await apiClient.get('/tasks');
        if (res.data && res.data.length > 0) {
          setTasks(res.data);
        }
      } catch (err) {
        // Fallback to demo mock
      }
    };
    fetchTasks();
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const columns = [
    { id: 'TODO', num: '01', title: 'To Do' },
    { id: 'IN_PROGRESS', num: '02', title: 'In Progress' },
    { id: 'IN_REVIEW', num: '03', title: 'In Review' },
    { id: 'DONE', num: '04', title: 'Done' },
  ];

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-1">02 / TASK KANBAN</div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Extracted Tasks.
          </h1>
          <p className="text-xs text-text-secondary mt-1 font-mono">Tasks generated automatically from meeting transcripts and commitments.</p>
        </div>
        <button
          onClick={() => {
            const newTask = {
              id: 'task-' + Date.now(),
              title: 'New action item',
              assignee: 'You',
              status: 'TODO',
              priority: 'MEDIUM',
              isAi: false,
            };
            setTasks(prev => [newTask, ...prev]);
          }}
          className="px-4 py-2 rounded-full bg-foreground text-background text-xs font-semibold uppercase tracking-wider hover:opacity-90 transition-opacity flex items-center gap-1.5 shadow-minimal w-fit"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Task</span>
        </button>
      </div>

      {/* Kanban Board Columns */}
      <DndContext sensors={sensors} collisionDetection={closestCenter}>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5 items-start">
          {columns.map(col => {
            const colTasks = tasks.filter(t => t.status === col.id);
            return (
              <div key={col.id} className="bg-surface/50 border border-border rounded-2xl p-4 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-border text-xs font-mono">
                  <div className="flex items-center gap-2">
                    <span className="text-text-muted">{col.num}</span>
                    <span className="font-semibold text-text-primary uppercase tracking-wider">{col.title}</span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-border bg-surface text-text-muted">
                    {colTasks.length}
                  </span>
                </div>

                <SortableContext items={colTasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-3 min-h-[160px]">
                    {colTasks.length === 0 ? (
                      <div className="p-6 text-center text-text-muted text-xs font-mono border border-dashed border-border rounded-xl">
                        No tasks
                      </div>
                    ) : (
                      colTasks.map(task => <SortableTaskItem key={task.id} task={task} />)
                    )}
                  </div>
                </SortableContext>
              </div>
            );
          })}
        </div>
      </DndContext>
    </div>
  );
};

export default TasksPage;
