<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { useTaskStore, type TaskTemplate, type RecurrenceType, TimerType } from '../stores/taskStore';
import { useSettingsStore } from '../stores/settingsStore';
import TaskFormFields from './TaskFormFields.vue';

const props = defineProps<{
    defaultRecurrence?: RecurrenceType;
    defaultPinned?: boolean;
}>();

const taskStore = useTaskStore();
const settingsStore = useSettingsStore();
const wrapperRef = ref<HTMLElement | null>(null); // To detect clicks outside
const isExpanded = ref(false);
const titleInput = ref('');

// Helper to reset the form to clean defaults
const getInitialData = () => ({
    timerType:  settingsStore.config.defaultTimerType || 'stopwatch',
    estimatedTime: 0,
    workSessionDuration: 0,
    breakDuration: 0,
    recurrenceType: settingsStore.config.defaultRecurrenceType || 'ghost',
    recurrenceInterval: 1,
    recurrenceDays: [],
    scheduledDate: taskStore.currentLogicalDate,
    isPinned: props.defaultPinned ?? false,
} as Partial<TaskTemplate>);

const formData = ref<Partial<TaskTemplate>>(getInitialData());

function handleClickOutside(event: MouseEvent) {
  if (wrapperRef.value && !wrapperRef.value.contains(event.target as Node)) {
    isExpanded.value = false;
    
    // Condition: Reset config only when input is empty AND we clicked away
    if (titleInput.value.trim() === '') {
      formData.value = getInitialData();
    }
  }
}

onMounted(() => document.addEventListener('click', handleClickOutside));
onUnmounted(() => document.removeEventListener('click', handleClickOutside));


function handleCancel() {
    isExpanded.value = false;
    titleInput.value = '';
    formData.value = getInitialData();
}

function handleSave() {
    if (!titleInput.value.trim()) return;

    if (formData.value.recurrenceType === 'ghost') {
        formData.value.scheduledDate = null;
    } else {
        formData.value.isPinned = false; // Scheduled tasks shouldn't be pinned
    }

    const newTaskData: Partial<TaskTemplate> = {
        ...formData.value,
        estimatedTime: (formData.value.estimatedTime || 0),
        workSessionDuration: (formData.value.workSessionDuration || 0),
        breakDuration: (formData.value.breakDuration || 0),
    };

    taskStore.addTemplate(titleInput.value.trim(), newTaskData);
    handleCancel(); // Reset and close
}
</script>

<template>
  <!-- Added ref="wrapperRef" to detect clicks -->
  <div class="task-creator-wrapper" ref="wrapperRef">
    
    <div class="creator-bar" :class="{ 'is-focused': isExpanded }">
      <input 
        v-model="titleInput" 
        @focus="isExpanded = true"
        placeholder="Create a new task..." 
        class="title-input"
        @keyup.enter="handleSave"
      />
      <button v-if="!isExpanded && titleInput.length > 0" @click="handleSave" class="quick-add-btn">
        <span class="material-icons">add_circle</span>
      </button>
    </div>

    <!-- DROPDOWN: Now uses a Transition and absolute positioning -->
    <Transition name="fade-slide">
      <div v-if="isExpanded" class="creator-dropdown-container">
        <div class="creator-dropdown-content">
          <TaskFormFields :formData="formData" />
          
          <div class="creator-actions">
            <button class="btn-save" @click="handleSave">Create Task</button>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.task-creator-wrapper {
  position: relative; /* Required for absolute child */
  margin-bottom: 24px;
  z-index: 100; /* Ensure it stays above the TaskList */
}

.creator-bar {
  display: flex;
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 8px 12px;
  transition: border-color 0.2s;
}

.creator-bar.is-focused {
  border-color: var(--accent-primary);
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
}

/* THE FLOATING DROPDOWN */
.creator-dropdown-container {
  position: absolute;
  top: 100%; /* Directly below the creator bar */
  left: 0;
  right: 0;
  background: var(--bg-secondary);
  border: 1px solid var(--accent-primary);
  border-top: none;
  border-radius: 0 0 12px 12px;
  box-shadow: 0 10px 25px rgba(0,0,0,0.4);
  z-index: 101;
}

.creator-dropdown-content {
  padding: 20px;
  max-height: 400px;
  overflow-y: auto; /* Just in case it's a small screen */
}

/* Smooth transition for opening/closing */
.fade-slide-enter-active, .fade-slide-leave-active {
  transition: all 0.2s ease;
}
.fade-slide-enter-from, .fade-slide-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

.title-input {
  flex: 1;
  background: transparent;
  border: none;
  color: var(--text-primary);
  outline: none;
}

.quick-add-btn {
    background: transparent;
    border: none;
    color: var(--accent-primary);
    cursor: pointer;
    display: flex;
    align-items: center;
    padding: 4px;
}

.quick-add-btn:hover {
    color: var(--text-primary);
}

.creator-dropdown {
    padding: 20px;
    background: var(--bg-primary);
    border-radius: 0 0 12px 12px;
}

.creator-actions {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    margin-top: 20px;
}

.btn-cancel {
    background: transparent;
    color: var(--text-secondary);
    border: none;
    padding: 8px 16px;
    cursor: pointer;
    border-radius: 6px;
}

.btn-cancel:hover {
    color: var(--text-primary);
    background: rgba(255, 255, 255, 0.05);
}

.btn-save {
    background: var(--accent-primary);
    color: #000;
    border: none;
    padding: 8px 16px;
    cursor: pointer;
    border-radius: 6px;
    font-weight: bold;
}
</style>