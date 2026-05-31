<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useTaskStore } from '../stores/taskStore';

const taskStore = useTaskStore();

const selectedTaskId = ref(''); 

const activePomodoroInfo = computed(() => {
    const id = taskStore.focusedPomodoroId;
    if (!id) return null;
    const inst = taskStore.instances[id];
    const temp = taskStore.templates[inst?.templateId];
    if (inst && temp) return { instance: inst, template: temp };
    return null;
});

const promptState = computed(() => taskStore.activePrompt);
const isOpen = computed(() => !!promptState.value && promptState.value.type !== 'hud');

watch(() => taskStore.activePrompt, (newVal) => {
    if (newVal?.dropdownOptions?.length) {
        selectedTaskId.value = newVal.dropdownOptions[0].value;
    }
}, { immediate: true });


function handleAction(action: string) {
    const instanceId = activePomodoroInfo.value?.instance.id || null;
    // --- WHAT CHANGED: Pass the selected task ID as payload ---
    taskStore.handlePromptAction(instanceId, action, selectedTaskId.value);
}

</script>

<template>
    <div v-if="isOpen  && promptState" class="pomodoro-overlay">
        <div class="pomodoro-modal">

            <div class="modal-header">
                <span class="task-name">
                    {{ activePomodoroInfo ? activePomodoroInfo.template.title : 'ACCOUNTABILITY CHECK' }}
                </span>
            </div>

            <div class="modal-body">
                <h2>{{ promptState.message }}</h2>
                
                <div v-if="promptState.timeString" class="break-timer">
                    {{ promptState.timeString }}
                </div>

                <!-- --- WHAT CHANGED: Added the Dropdown UI for Alibi assignment --- -->
                <div v-if="promptState.dropdownOptions" class="modal-dropdown-container">
                    <label class="dropdown-label">Allocate hostage time to:</label>
                    <select v-model="selectedTaskId" class="modal-select">
                        <option v-for="opt in promptState.dropdownOptions" :key="opt.value" :value="opt.value">
                            {{ opt.label }}
                        </option>
                    </select>
                </div>

                <div class="action-grid">
                    <button 
                        v-for="btn in promptState.buttons" 
                        :key="btn.action"
                        :class="btn.className"
                         @click="handleAction(btn.action)"
                    >
                        {{ btn.label }}
                    </button>
                </div>
            </div>

        </div>
    </div>
</template>

<style scoped>
.pomodoro-overlay {
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0, 0, 0, 0.85);
    z-index: 2000;
    display: flex; justify-content: center; align-items: center;
}

.pomodoro-modal {
    background: var(--bg-secondary);
    border: 1px solid var(--border-color);
    border-top: 4px solid var(--accent-primary);
    border-radius: 12px;
    width: 400px;
    max-width: 90vw;
    text-align: center;
    box-shadow: 0 15px 35px rgba(0, 0, 0, 0.5);
    overflow: hidden;
}

.modal-header {
    background: var(--bg-primary);
    padding: 10px;
    font-size: 0.85rem;
    color: var(--text-secondary);
    text-transform: uppercase;
    letter-spacing: 1px;
}

.modal-body { padding: 30px; }
.modal-body h2 { margin: 0 0 25px 0; color: var(--text-primary); }

.break-timer {
    font-family: monospace;
    font-size: 4rem;
    font-weight: bold;
    color: #9ece6a;
    margin: 0 0 30px 0;
    text-shadow: 0 0 20px rgba(158, 206, 106, 0.2);
}

.action-grid { display: flex; flex-direction: column; gap: 10px; }

.action-grid button {
    padding: 12px;
    border-radius: 8px;
    font-weight: bold;
    font-size: 1rem;
    cursor: pointer;
    border: none;
    transition: all 0.2s;
}

.btn-primary { background: var(--accent-primary); color: #000; }
.btn-primary:hover { opacity: 0.9; transform: translateY(-1px); }

.btn-secondary { background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); }
.btn-secondary:hover { background: rgba(255, 255, 255, 0.05); }

.btn-danger { background: transparent; color: #f7768e; border: 1px solid rgba(247, 118, 142, 0.3); }
.btn-danger:hover { background: rgba(247, 118, 142, 0.1); }


/* --- WHAT CHANGED: Styling for the new dropdown in the main modal --- */
.modal-dropdown-container {
    margin-bottom: 25px;
    text-align: left;
}
.dropdown-label {
    display: block;
    font-size: 0.85rem;
    color: var(--text-secondary);
    margin-bottom: 8px;
    text-transform: uppercase;
}
.modal-select {
    width: 100%;
    padding: 12px;
    background: rgba(0, 0, 0, 0.2);
    border: 1px solid var(--border-color);
    color: var(--text-primary);
    border-radius: 8px;
    font-size: 1rem;
}
.modal-select:focus {
    outline: none;
    border-color: var(--accent-primary);
}
</style>