<script setup lang="ts">
import { ref, computed } from 'vue';
import { useTaskStore } from '../stores/taskStore';
import { getMonthLabel, getWeekStartLabel, getDayLabel, formatDurationHHMM } from '../utils/timeUtils';

const taskStore = useTaskStore();

// UI State: Which days are expanded? (Array of YYYY-MM-DD strings)
const expandedDays = ref<string[]>([]);

function toggleDay(dateStr: string) {
    const index = expandedDays.value.indexOf(dateStr);
    if (index > -1) {
        expandedDays.value.splice(index, 1);
    } else {
        expandedDays.value.push(dateStr);
    }
}


interface DayGroup {
    totalTime: number;
    slackTime: number; // No longer lazy/missing
    instances: any[];
}

interface WeekGroup {
    totalTime: number;
    slackTime: number;
    days: Record<string, DayGroup>;
}

interface MonthGroup {
    totalTime: number;
    slackTime: number;
    weeks: Record<string, WeekGroup>;
}

type GroupedTimeline = Record<string, MonthGroup>;

// --- DATA GROUPING LOGIC ---
// We build a nested tree: Month -> Week -> Day -> Instances
const groupedTimeline = computed<GroupedTimeline>(() => {
    const tree: GroupedTimeline = {};

    // 1. Get all instances, sort from newest to oldest
    const allInstances = Object.values(taskStore.instances).sort((a, b) => b.date.localeCompare(a.date));

    allInstances.forEach(inst => {
        const template = taskStore.templates[inst.templateId];
        if (!template) return;

        // Skip instances that have 0 time spent AND are still 'todo' (irrelevant history)
        //if (inst.timeSpent === 0 && inst.status === 'todo') return;

        const monthLabel = getMonthLabel(inst.date);
        const weekLabel = getWeekStartLabel(inst.date);
        const dayLabel = inst.date;

        // Ensure Month exists
        if (!tree[monthLabel]) {
            tree[monthLabel] = { totalTime: 0, slackTime: 0, weeks: {} };
        }

        // Ensure Week exists
         if (!tree[monthLabel].weeks[weekLabel]) {
            tree[monthLabel].weeks[weekLabel] = { totalTime: 0, slackTime: 0, days: {} };
        }

        // Ensure Day exists
        if (!tree[monthLabel].weeks[weekLabel].days[dayLabel]) {
            const daySlack = taskStore.dailyMetrics[dayLabel]?.slack || 0;
            tree[monthLabel].weeks[weekLabel].days[dayLabel] = { 
                totalTime: 0, 
                slackTime: daySlack, 
                instances: [] 
            };
            // Propagate slack up the tree
            tree[monthLabel].slackTime += daySlack;
            tree[monthLabel].weeks[weekLabel].slackTime += daySlack;
        }

        // Add instance and tally times
        const enrichedInstance = { ...inst, title: template.title };
        tree[monthLabel].weeks[weekLabel].days[dayLabel].instances.push(enrichedInstance);

        tree[monthLabel].totalTime += inst.timeSpent;
        tree[monthLabel].weeks[weekLabel].totalTime += inst.timeSpent;
        tree[monthLabel].weeks[weekLabel].days[dayLabel].totalTime += inst.timeSpent;
    });

    return tree;
});

// Helper for UI badges
function getStatusClass(status: string) {
    if (status === 'completed') return 'status-completed';
    if (status === 'failed') return 'status-failed';
    if (status === 'overdue') return 'status-overdue';
    return 'status-todo';
}
</script>

<template>
    <div class="view-container">
        <div class="top-bar">
            <h2>Timeline Summary</h2>
        </div>

        <p class="subtitle">Review your historical activity and success rates.</p>

        <div class="timeline-container">
            <!-- MONTH BLOCK -->
            <div v-for="(monthData, monthLabel) in groupedTimeline" :key="monthLabel" class="month-block">
                <div class="month-header">
                    <h3>{{ monthLabel }}</h3>
                    <span class="time-badge main-badge">{{ formatDurationHHMM(monthData.totalTime) || '0m' }}</span>
                </div>

                <!-- WEEK BLOCK -->
               
                <div class="weeks-grid">
                    <div v-for="(weekData, weekLabel) in monthData.weeks" :key="weekLabel" class="week-block">
                        <div class="week-header">
                        <h4>{{ weekLabel }}</h4>
                        <span class="time-badge sub-badge">{{ formatDurationHHMM(weekData.totalTime) || '0m' }}</span>
                    </div>

                      <!-- DAY BLOCK -->
                        <div class="day-list">
                            <div v-for="(dayData, dayDate) in weekData.days" :key="dayDate" class="day-block">

                                <!-- Clickable Accordion Row -->
                                <div class="day-header" @click="toggleDay(dayDate)"
                                    :class="{ 'is-expanded': expandedDays.includes(dayDate) }">
                                    <div class="day-title">
                                        <span class="material-icons chevron">
                                            {{ expandedDays.includes(dayDate) ? 'expand_more' : 'chevron_right' }}
                                        </span>
                                        <span>{{ getDayLabel(dayDate) }}</span>
                                    </div>

                                    <div class="day-metrics">
                                        <span v-if="dayData.slackTime > 0" class="time-badge slack-badge" title="Daily Slacking Total">
                                            <span class="material-icons" style="font-size: 14px; margin-right: 4px;">running_with_errors</span>
                                            {{ formatDurationHHMM(dayData.slackTime) }}
                                        </span>
                                        <span class="time-badge day-badge">
                                            {{ formatDurationHHMM(dayData.totalTime) || '0m' }}
                                        </span>
                                    </div>
                                  
                                </div>

                                <!-- EXPANDED ACTIVITIES LIST -->
                                <div v-if="expandedDays.includes(dayDate)" class="activities-list">
                                    <div v-for="inst in dayData.instances" :key="inst.id" class="activity-row">
                                        <span class="activity-title">{{ inst.title }}</span>

                                        <div class="activity-meta">
                                            <span class="activity-time">{{ formatDurationHHMM(inst.timeSpent) || '0m'
                                                }}</span>
                                            <span class="status-badge" :class="getStatusClass(inst.status)">
                                                {{ inst.status.toUpperCase() }}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                            </div>
                        </div>



                </div>
            </div> 
            </div>

            <!-- Empty State -->
            <div v-if="Object.keys(groupedTimeline).length === 0" class="empty-state">
                <span class="material-icons">history</span>
                <p>No historical data yet. Complete some tasks to populate the timeline!</p>
            </div>
        </div>
    </div>
</template>

<style scoped>
.view-container {
    display: flex;
    flex-direction: column;
    height: 100%;
}

.top-bar {
    margin-bottom: 5px;
}

.subtitle {
    color: var(--text-secondary);
    margin-bottom: 25px;
    font-size: 0.95rem;
}

.timeline-container {
    flex-grow: 1;
   
    padding-right: 10px;
}

/* Time Badges */
.time-badge {
    font-family: monospace;
    font-weight: bold;
    padding: 4px 8px;
    border-radius: 6px;
    font-size: 1.1rem;
}

.main-badge {
    background: var(--accent-primary);
    color: #000;
}

.sub-badge {
    background: rgba(255, 255, 255, 0.1);
    color: var(--text-primary);
}

.day-badge {
    background: transparent;
    color: var(--text-secondary);
    border: 1px solid var(--border-color);
}

/* Month Header */
.month-block {
    margin-bottom: 40px;
}

.month-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 2px solid var(--border-color);
    padding-bottom: 10px;
    margin-bottom: 20px;
}

.month-header h3 {
    color: var(--text-primary);
    font-size: 1.4rem;
    margin: 0;
}

/* Week Grid & Columns */
.weeks-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
    gap: 20px;
    align-items: start; /* Prevents columns from stretching vertically */
}

.week-block {
    background: rgba(255, 255, 255, 0.02); /* Subtle card background */
    border: 1px solid var(--border-color);
    border-radius: 12px;
    padding: 15px;
}

.week-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 15px;
    padding-bottom: 10px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.week-header h4 { 
    color: var(--text-secondary); 
    font-size: 1.05rem; 
    margin: 0; 
    font-weight: 600; 
}


.day-list{
    display: flex;
    flex-direction: column-reverse;
}
/* Day Block (Accordion) */
.day-block {
    margin-bottom: 10px;
    background: var(--bg-secondary);
    border: 1px solid var(--border-color);
    border-radius: 8px;
    overflow: hidden;
}

.day-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    cursor: pointer;
    transition: background-color 0.2s;
}


.day-metrics {
    display: flex;
    gap: 10px;
    align-items: center;
}

.slack-badge {
    background: rgba(247, 118, 142, 0.15);
    color: #f7768e;
    border: 1px solid rgba(247, 118, 142, 0.4);
    font-size: 0.85rem; /* Slightly smaller than task time */
}

.day-header:hover {
    background: rgba(255, 255, 255, 0.05);
}

.day-header.is-expanded {
    border-bottom: 1px solid var(--border-color);
}

.day-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
    color: var(--text-primary);
}

.chevron {
    color: var(--text-secondary);
    transition: transform 0.2s;
}

/* Expanded Activities */
.activities-list {
    padding: 10px 16px;
    background: rgba(0, 0, 0, 0.1);
    /* Slightly darker inset feel */
}

.activity-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 0;
    border-bottom: 1px dashed var(--border-color);
}

.activity-row:last-child {
    border-bottom: none;
}

.activity-title {
    font-size: 0.95rem;
    color: var(--text-primary);
}

.activity-meta {
    display: flex;
    align-items: center;
    gap: 15px;
}

.activity-time {
    font-family: monospace;
    color: var(--text-secondary);
    font-weight: bold;
    font-size : 1.0rem;
}

/* Status Badges */
.status-badge {
    font-size: 0.7rem;
    font-weight: 900;
    padding: 4px 8px;
    border-radius: 4px;
    letter-spacing: 0.5px;
}

.status-completed {
    background: rgba(158, 206, 106, 0.15);
    color: #9ece6a;
    border: 1px solid #9ece6a;
}

.status-failed {
    background: rgba(247, 118, 142, 0.15);
    color: #f7768e;
    border: 1px solid #f7768e;
}

.status-overdue {
    background: rgba(242, 203, 108, 0.15);
    color: #f2cb6c;
    border: 1px solid #f2cb6c;
}

.status-todo {
    background: rgba(255, 255, 255, 0.1);
    color: var(--text-secondary);
}

/* Empty State */
.empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 50px 20px;
    color: var(--text-secondary);
    text-align: center;
}

.empty-state .material-icons {
    font-size: 48px;
    margin-bottom: 15px;
    opacity: 0.5;
}
</style>