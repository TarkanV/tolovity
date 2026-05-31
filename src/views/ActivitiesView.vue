
<!-- ActivitiesView.vue -->
<script setup lang="ts">
import { ref, computed, reactive } from 'vue';
import { useTaskStore } from '../stores/taskStore';
import { useSettingsStore } from '../stores/settingsStore';
import { getLocalDateString } from '../utils/timeUtils';

// Import our new components
import TaskList from '../components/TaskList.vue';
import TaskItem from '../components/TaskItem.vue'; // Optional, but good practice
import TaskCreator from '../components/TaskCreator.vue';


import TaskSidebar from '../components/TaskSidebar.vue';
import NoticeBanner from '../components/NoticeBanner.vue';
import TopControls from '../components/TopControls.vue';

import { onMounted } from 'vue';




// --- Modal ---
const isModalOpen = ref(false);
const editingTemplateId = ref<string | null>(null);
const editingInstanceId = ref<string | null>(null); 

const taskStore = useTaskStore();



// --- STATE for the View ---
const activeDate = ref(taskStore.currentLogicalDate);

// Initial load for today when the component is created

onMounted(() => {
    taskStore.runRolloverSweep();
});

taskStore.loadAndSpawnInstancesForDate(activeDate.value);


// --- DATA FETCHING (from the store) ---
// This is where we call our store's computed getters
const overdueInstances = computed(() => taskStore.getOverdueInstances());
const dailyInstances = computed(() => taskStore.getDailyInstances(activeDate.value));
const pinnedGhosts = computed(() => taskStore.getPinnedGhosts());

const dailyTodo = computed(() => dailyInstances.value.filter(i => i.status !== 'completed'));
const dailyCompleted = computed(() => dailyInstances.value.filter(i => i.status === 'completed'));

// 1. Strict Tasks: High commitment, generate overdue/fail status.
const dailyStrict = computed(() => {
    return dailyInstances.value.filter(inst => {
        const template = taskStore.templates[inst.templateId];
        return inst.status !== 'completed' && !template?.lenientMode;
    });
});

// 2. Lenient Tasks: "Do from time to time", no pressure.
const dailyLenient = computed(() => {
    return dailyInstances.value.filter(inst => {
        const template = taskStore.templates[inst.templateId];
        return inst.status !== 'completed' && template?.lenientMode;
    });
});


const collapsed = reactive({
    overdue: false,
    daily: false,
    completed: true, // Start completed as collapsed to save space
    lenient: true,
    ghosts: false
});

// --- ACTIONS ---


function handleEdit({ templateId, instanceId }: { templateId: string, instanceId?: string }) {
    editingTemplateId.value = templateId;
    editingInstanceId.value = instanceId || null;
    isModalOpen.value = true;
}

// Nav helpers
// Nav helpers (FIXED: No more toISOString)
function goToYesterday() {
  const d = new Date(activeDate.value);
  d.setDate(d.getDate() - 1);
  activeDate.value = getLocalDateString(d); // <-- SAFELY GET STRING
  taskStore.loadAndSpawnInstancesForDate(activeDate.value);
}

function goToToday() {
  activeDate.value = taskStore.currentLogicalDate; // <-- SNAP TO REACTIVE STORE DATE
}




</script>

<template>
  <div class="view-container">
    <TopControls />
    <NoticeBanner />
    <div class="top-bar">
      <h2>Activities</h2>
      <div class="date-nav">
        <button @click="goToYesterday" class="icon-button" title="Previous Day">
          <span class="material-icons">chevron_left</span>
        </button>
        <span class="date-display">{{ activeDate === taskStore.currentLogicalDate ? 'Today' : activeDate }}</span>
        <button @click="goToToday" class="icon-button" title="Go to Today" v-if="activeDate !== taskStore.currentLogicalDate">
          <span class="material-icons">today</span>
        </button>
      </div>
    </div>

      <!-- Add Task Form -->
    <TaskCreator default-recurrence="ghost" :default-pinned="true"/>





    <div class="tasks-container">
      

      <!-- Section 1: Today's Tasks -->
       <div class="task-section" v-if="dailyStrict.length > 0 || (dailyStrict.length === 0 && dailyLenient.length === 0)">
        <h3 class="section-title collapsible" @click="collapsed.daily = !collapsed.daily">
          <span class="material-icons chevron" :class="{ rotated: collapsed.daily }">expand_more</span>
          {{ activeDate === taskStore.currentLogicalDate ? "Today's Plan" : "Daily Plan" }}
        </h3>
        <!-- WHAT CHANGED: Now binds to dailyStrict -->
        <TaskList v-if="!collapsed.daily" :instances="dailyStrict" @edit-task="handleEdit"/>
      </div>

      <!-- --- WHAT CHANGED: NEW Section for Lenient/Optional tasks --- -->
      <div class="task-section" v-if="dailyLenient.length > 0">
        <h3 class="section-title collapsible" @click="collapsed.lenient = !collapsed.lenient">
          <span class="material-icons chevron" :class="{ rotated: collapsed.lenient }">expand_more</span>
          Optional / Lenient
        </h3>
        <TaskList v-if="!collapsed.lenient" :instances="dailyLenient" @edit-task="handleEdit"/>
      </div>
      <!-- Section 2: Overdue Tasks -->
        <div 
        class="task-section" 
        v-if="activeDate === taskStore.currentLogicalDate && overdueInstances.length > 0"
      >
        <h3 class="section-title collapsible" @click="collapsed.overdue = !collapsed.overdue">
          <span class="material-icons chevron" :class="{ rotated: collapsed.overdue }">expand_more</span>
          Overdue
        </h3>
        <TaskList  v-if="!collapsed.overdue" :instances="overdueInstances" @edit-task="handleEdit"/>
      </div>

       <!-- ---Completed Section --- -->
      <div class="task-section" v-if="dailyCompleted.length > 0">
        <h3 class="section-title collapsible" @click="collapsed.completed = !collapsed.completed">
          <span class="material-icons chevron" :class="{ rotated: collapsed.completed }">expand_more</span>
          Completed
        </h3>
        <TaskList v-if="!collapsed.completed" :instances="dailyCompleted" @edit-task="handleEdit"/>
      </div>

      <!-- Section 3: Pinned Ghost Tasks -->
      <div class="task-section" v-if="pinnedGhosts.length > 0">
        <h3 class="section-title collapsible" @click="collapsed.ghosts = !collapsed.ghosts">
          <span class="material-icons chevron" :class="{ rotated: collapsed.ghosts }">expand_more</span>
          Pinned & Unscheduled
        </h3>
        <TaskList v-if="!collapsed.ghosts" :templates="pinnedGhosts" @edit-task="handleEdit"/>
      </div>
    </div>

     <!-- Add this at the very bottom of the template -->
    <TaskSidebar 
    :is-open="isModalOpen" 
    :template-id="editingTemplateId" 
    :instance-id="editingInstanceId"
    @close="isModalOpen = false" 
    />
    
    
  </div>
</template>

<style scoped>
.view-container {
  display: flex;
  flex-direction: column;
  height: 100%;
  position : relative;
}

.top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
  position : relative;
  
}

.date-nav {
  display: flex;
  align-items: center;
  gap: 10px;
  background-color: var(--bg-secondary);
  padding: 5px 10px;
  border-radius: 8px;
}

.date-display {
  font-weight: 600;
}

.add-task-form {
  display: flex;
  margin-bottom: 30px;
}
/* ... all the other styles from your previous ActivitiesView go here ... */
.tasks-container {
 
  flex-grow: 1;
 
  
}

.view-container{
  padding : 20px 20px;
}

.task-section {
  margin-bottom: 30px;
}

.section-title {
  color: var(--text-secondary);
  margin-bottom: 15px;
  text-transform: uppercase;
  font-size: 0.9em;
  font-weight: 700;
}

.section-title.collapsible {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    user-select: none;
    transition: color 0.2s;
}
.section-title.collapsible:hover { color: var(--text-primary); }

.chevron {
    font-size: 18px;
    transition: transform 0.3s ease;
    color: var(--accent-primary);
}
.chevron.rotated { transform: rotate(-90deg); }

.add-box {
  display: flex;
  background: var(--bg-secondary);
  border-radius: 10px;
  padding: 4px 4px 4px 12px;
  border: 1px solid var(--border-color);
  margin-bottom: 20px;
}
.add-box input {
  flex: 1;
  background: transparent;
  border: none;
  color: white;
  outline: none;
}
.add-action-btn {
  background: var(--accent-primary);
  color: #1a1a1a;
  border-radius: 6px;
  padding: 6px 12px;
  cursor: pointer;
}
</style>