<script setup lang="ts">
import TaskItem from './TaskItem.vue';
import type { TaskInstance, TaskTemplate } from '../stores/taskStore';

// This component accepts either an array of Instances OR Templates
defineProps<{
  instances?: TaskInstance[];
  templates?: TaskTemplate[]; // For Ghost tasks
}>();

defineEmits(['edit-task', 'schedule']); 

</script>

<template>
  <div class="task-list">
    <!-- If we have instances, loop through them and pass the instanceId -->
    <TaskItem 
      v-for="instance in instances" 
      :key="instance.id"
      :instance-id="instance.id"
       @edit="$emit('edit-task', $event)" 
    />

    <!-- If we have templates, loop through them and pass the templateId -->
    <TaskItem
      v-for="template in templates"
      :key="template.id"
      :template-id="template.id"
      @edit="$emit('edit-task', $event)"
      @schedule="$emit('schedule', $event)" 
    />
  </div>
</template>

<style scoped>
.task-list {
  display: flex;
  flex-direction: column;
  gap: 10px; /* Provides spacing between items */
}
</style>