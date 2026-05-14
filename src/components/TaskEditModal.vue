<script setup lang="ts">
import { ref, watch } from 'vue';
import { useTaskStore, type TaskTemplate } from '../stores/taskStore';
import TaskFormFields from './TaskFormFields.vue'; // <-- Import the new component

const props = defineProps<{ templateId: string | null; isOpen: boolean; }>();
const emit = defineEmits(['close']);
const taskStore = useTaskStore();

const formData = ref<Partial<TaskTemplate>>({});

watch(() => props.isOpen, (newVal) => {
    if (newVal && props.templateId) {
        const original = taskStore.templates[props.templateId];
        if (original) {
            formData.value = JSON.parse(JSON.stringify(original));
            formData.value.estimatedTime = (formData.value.estimatedTime || 0) / 60;
            formData.value.workSessionDuration = (formData.value.workSessionDuration || 0) / 60;
            formData.value.breakDuration = (formData.value.breakDuration || 0) / 60;
        }
    }
});

function handleSave() {
    if (!props.templateId) return;
    if (formData.value.recurrenceType === 'ghost') formData.value.scheduledDate = null;

    const updates: Partial<TaskTemplate> = {
        ...formData.value,
        estimatedTime: (formData.value.estimatedTime || 0) * 60,
        workSessionDuration: (formData.value.workSessionDuration || 0) * 60,
        breakDuration: (formData.value.breakDuration || 0) * 60,
    };
    taskStore.updateTemplate(props.templateId, updates);
    emit('close');
}
</script>

<template>
    <div v-if="isOpen" class="modal-overlay" @click.self="emit('close')">
        <div class="modal-content">
            <h2>Edit Task Template</h2>

            <!-- The Title is specific to the modal, so we keep it here -->
            <div class="form-group" style="margin-bottom: 15px;">
                <label style="font-size: 0.85em; color: var(--text-secondary);">Title</label>
                <input v-model="formData.title" type="text"
                    style="width: 100%; padding: 10px; background: var(--bg-primary); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 6px;" />
            </div>

            <!-- MAGIC: We drop the reusable fields in here -->
            <TaskFormFields :formData="formData" />

            <div class="modal-actions">
                <button type="button" class="btn-cancel" @click="emit('close')">Cancel</button>
                <button type="button" class="btn-save" @click="handleSave">Save Changes</button>
            </div>
        </div>
    </div>
</template>

<style scoped>
.modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.7);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 1000;
}

.modal-content {
    background: var(--bg-secondary);
    padding: 30px;
    border-radius: 12px;
    width: 500px;
    max-width: 90vw;
    color: var(--text-primary);
    border: 1px solid var(--border-color);
}

.modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 25px;
}

.btn-cancel,
.btn-save {
    padding: 10px 20px;
    border-radius: 6px;
    cursor: pointer;
    font-weight: bold;
}

.btn-cancel {
    background: transparent;
    color: var(--text-primary);
    border: none;
}

.btn-save {
    background: var(--accent-primary);
    color: #000;
    border: none;
}
</style>