<!-- PlannerView -->
<script setup lang="ts">
import { ref, computed, reactive } from 'vue';
import { useTaskStore } from '../stores/taskStore';
import TaskList from '../components/TaskList.vue';

import TaskCreator from '../components/TaskCreator.vue';
//import TaskEditModal from '../components/TaskEditModal.vue';
import TaskSidebar from '../components/TaskSidebar.vue';
import ScheduleModal from '../components/ScheduleModal.vue';


const upcomingTemplates = computed(() => taskStore.upcomingTemplates);
const pendingTemplates = computed(() => taskStore.pendingTemplates);
const archivedTemplates = computed(() => taskStore.archivedTemplates);


const collapsed = reactive({
    upcoming: false,
    pending: false,
    archive: true // Hide archive by default
});

const taskStore = useTaskStore();


// Modal State
const isModalOpen = ref(false);
const editingTemplateId = ref<string | null>(null);


const isScheduleOpen = ref(false);
const schedulingTemplateId = ref<string | null>(null);

    
function handleSchedule(id: string) {
    console.log("handling schedule");
    schedulingTemplateId.value = id;
    isScheduleOpen.value = true;
   
}


function openEditModal({ templateId }: { templateId: string }) {

  editingTemplateId.value = templateId;
  console.log(editingTemplateId.value);
  isModalOpen.value = true;

}

// Convert the Templates dictionary into an array for the UI
const allTemplates = computed(() => Object.values(taskStore.templates));
</script>

<template>
  <div class="view-container">
    <h2>Task Planner & Backlog</h2>
    <p style="color: var(--text-secondary); margin-bottom: 20px;">
      Manage all your task templates, schedules, and recurrence rules here.
    </p>

    <!-- Add Task Form -->
    <TaskCreator default-recurrence="ghost" :default-pinned="true" />

    <div class="templates-list">
        <!-- Section 1: Upcoming (Commitments) -->
      <div class="task-section">
        <h3 class="section-title collapsible" @click="collapsed.upcoming = !collapsed.upcoming">
          <span class="material-icons chevron" :class="{ rotated: collapsed.upcoming }">expand_more</span>
          Upcoming
        </h3>
        <TaskList v-if="!collapsed.upcoming" :templates="upcomingTemplates" @edit-task="openEditModal" @schedule="handleSchedule" />
      </div>

      <!-- --- WHAT CHANGED: NEW Section for Pending --- -->
      <div class="task-section" v-if="pendingTemplates.length > 0" style="margin-top: 25px;">
        <h3 class="section-title collapsible" @click="collapsed.pending = !collapsed.pending">
          <span class="material-icons chevron" :class="{ rotated: collapsed.pending }">expand_more</span>
          Pending
        </h3>
        <TaskList v-if="!collapsed.pending" :templates="pendingTemplates" @edit-task="openEditModal" @schedule="handleSchedule" />
      </div>

      <!-- Section 3: Archived Templates -->
      <div class="task-section" v-if="archivedTemplates.length > 0" style="margin-top: 40px; opacity: 0.7;">
        <h3 class="section-title collapsible" @click="collapsed.archive = !collapsed.archive">
          <span class="material-icons chevron" :class="{ rotated: collapsed.archive }">expand_more</span>
          Archived Tasks (Completed Ghosts)
        </h3>
        <TaskList v-if="!collapsed.archive" :templates="archivedTemplates" @edit-task="openEditModal" @schedule="handleSchedule" />
      </div>
    </div>

    <TaskSidebar 
    :is-open="isModalOpen" 
    :template-id="editingTemplateId" 
    
    @close="isModalOpen = false" 
    />
    
  </div>

  <ScheduleModal 
        :is-open="isScheduleOpen" 
        :template-id="schedulingTemplateId" 
        @close="isScheduleOpen = false" 
    />
</template>

<style scoped>
.view-container {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.add-task-form {
  display: flex;
  margin-bottom: 30px;
}

.add-task-form input {
  flex-grow: 1;
  padding: 10px;
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  color: white;
  border-radius: 6px 0 0 6px;
}

.add-btn {
  background: var(--accent-primary);
  color: black;
  padding: 10px 20px;
  border-radius: 0 6px 6px 0;
  cursor: pointer;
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
</style>