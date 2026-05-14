<script setup lang="ts">
import { ref, computed } from 'vue';
import { useTaskStore } from '../stores/taskStore';
import TaskList from '../components/TaskList.vue';

import TaskCreator from '../components/TaskCreator.vue';
//import TaskEditModal from '../components/TaskEditModal.vue';
import TaskSidebar from '../components/TaskSidebar.vue';

const taskStore = useTaskStore();


// Modal State
const isModalOpen = ref(false);
const editingTemplateId = ref<string | null>(null);
    



function openEditModal(templateId: string) {
  editingTemplateId.value = templateId;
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
      <!-- We re-use TaskList. We need to listen for an edit event (we'll add that next) -->
      <TaskList 
        :templates="allTemplates" 
        @edit-task="openEditModal" 
      />
    </div>

    <TaskSidebar 
    :is-open="isModalOpen" 
    :template-id="editingTemplateId" 
    @close="isModalOpen = false" 
    />
  </div>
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
</style>