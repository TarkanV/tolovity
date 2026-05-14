<script setup lang="ts">
import { ref, computed } from 'vue';
import { useTaskStore } from '../stores/taskStore';

// Import our new components
import TaskList from '../components/TaskList.vue';
import TaskItem from '../components/TaskItem.vue'; // Optional, but good practice
import TaskCreator from '../components/TaskCreator.vue';

//import TaskEditModal from '../components/TaskEditModal.vue';
import TaskSidebar from '../components/TaskSidebar.vue';
import NoticeBanner from '../components/NoticeBanner.vue';
import TopControls from '../components/TopControls.vue';
// --- Modal ---
const isModalOpen = ref(false);
const editingTemplateId = ref<string | null>(null);
const editingInstanceId = ref<string | null>(null); 

const taskStore = useTaskStore();

// --- STATE for the View ---
const activeDate = ref(taskStore.getLogicalDate());


// --- DATA FETCHING (from the store) ---
// This is where we call our store's computed getters
const overdueInstances = computed(() => taskStore.getOverdueInstances());
const dailyInstances = computed(() => taskStore.getDailyInstances(activeDate.value));
const pinnedGhosts = computed(() => taskStore.getPinnedGhosts());

// --- ACTIONS ---


function handleEdit({ templateId, instanceId }: { templateId: string, instanceId?: string }) {
    editingTemplateId.value = templateId;
    editingInstanceId.value = instanceId || null;
    isModalOpen.value = true;
}

// Nav helpers
function goToYesterday() {
  const d = new Date(activeDate.value);
  d.setDate(d.getDate() - 1);
  activeDate.value = d.toISOString().split('T')[0];
  // Load tasks for the new date
  taskStore.loadAndSpawnInstancesForDate(activeDate.value);
}

function goToToday() {
  activeDate.value = taskStore.getLogicalDate();
}

// Initial load for today when the component is created
taskStore.loadAndSpawnInstancesForDate(activeDate.value);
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
        <span class="date-display">{{ activeDate === taskStore.getLogicalDate() ? 'Today' : activeDate }}</span>
        <button @click="goToToday" class="icon-button" title="Go to Today" v-if="activeDate !== taskStore.getLogicalDate()">
          <span class="material-icons">today</span>
        </button>
      </div>
    </div>

      <!-- Add Task Form -->
    <TaskCreator default-recurrence="ghost" :default-pinned="true" />





    <div class="tasks-container">
      <!-- Section 1: Overdue Tasks -->
      <div class="task-section" v-if="overdueInstances.length > 0">
        <h3 class="section-title">Overdue</h3>
        <TaskList :instances="overdueInstances" @edit-task="handleEdit"/>
      </div>

      <!-- Section 2: Today's Tasks -->
      <div class="task-section">
        <h3 class="section-title">Today's Plan</h3>
        <TaskList :instances="dailyInstances" @edit-task="handleEdit"/>
      </div>

      <!-- Section 3: Pinned Ghost Tasks -->
      <div class="task-section" v-if="pinnedGhosts.length > 0">
        <h3 class="section-title">Pinned & Unscheduled</h3>
        <TaskList :templates="pinnedGhosts" @edit-task="handleEdit"/>
      </div>
    </div>

     <!-- Add this at the very bottom of the template -->
    <TaskSidebar 
    :is-open="isModalOpen" 
    :template-id="editingTemplateId" 
    :instance-id="editingInstanceId"
    @close="isModalOpen = false" 
    />
     <!--
     <TaskEditModal :is-open="isModalOpen" :template-id="editingTemplateId" @close="isModalOpen = false" />
    -->
  </div>
</template>

<style scoped>
.view-container {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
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
  overflow-y: auto; /* Allows the list to scroll if it gets too long */
  flex-grow: 1;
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