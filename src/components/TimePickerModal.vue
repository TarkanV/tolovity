<script setup lang="ts">
import { ref, watch, computed } from 'vue';
import { parseTimeString, secondsToShortString } from '../utils/timeUtils';

const props = defineProps<{
    isOpen: boolean;
    initialSeconds: number;
    title?: string;
}>();

const emit = defineEmits(['close', 'save']);

const internalSeconds = ref(0);
const stringInput = ref("");

// When modal opens, sync the internal state
watch(() => props.isOpen, (newVal) => {
    if (newVal) {
        internalSeconds.value = props.initialSeconds;
        stringInput.value = secondsToShortString(props.initialSeconds);
    }
});

// Computed views for the dials
const hours = computed(() => Math.floor(internalSeconds.value / 3600));
const minutes = computed(() => Math.floor((internalSeconds.value % 3600) / 60));

// --- INTERACTION LOGIC ---

function modifyTime(secondsToAdd: number) {
    internalSeconds.value = Math.max(0, internalSeconds.value + secondsToAdd);
    stringInput.value = secondsToShortString(internalSeconds.value);
}

// Handles typing in the individual hour/minute inputs
function setHours(e: Event) {
    const h = parseInt((e.target as HTMLInputElement).value) || 0;
    const currentSecondsRemainder = internalSeconds.value % 60; // Keep the '30s' part
    internalSeconds.value = (h * 3600) + (minutes.value * 60) + currentSecondsRemainder;
    stringInput.value = secondsToShortString(internalSeconds.value);
}

function setMinutes(e: Event) {
    const m = parseInt((e.target as HTMLInputElement).value) || 0;
    const currentSecondsRemainder = internalSeconds.value % 60; // Keep the '30s' part
    internalSeconds.value = (hours.value * 3600) + (m * 60) + currentSecondsRemainder;
    stringInput.value = secondsToShortString(internalSeconds.value);
}

function handleManualEnter() {
    handleStringParse(); // First, turn the text into seconds
    handleSave();        // Second, emit the save and close
}

// Handles parsing the raw text input box
function handleStringParse() {
    internalSeconds.value = parseTimeString(stringInput.value);
    stringInput.value = secondsToShortString(internalSeconds.value); // Clean it up visually
}

// Wheel (Scroll) Handlers
function handleWheel(unit: 'h' | 'm', e: WheelEvent) {
    const direction = e.deltaY > 0 ? -1 : 1; // scroll up = add, scroll down = subtract
    const amount = unit === 'h' ? 3600 : 60;
    modifyTime(direction * amount);
}

// Select all text on focus (simulates the "auto-overwrite" UX you wanted)
function handleFocus(e: FocusEvent) {
    (e.target as HTMLInputElement).select();
}

function handleSave() {
    emit('save', internalSeconds.value);
    emit('close');
}
</script>

<template>
    <div v-if="isOpen" class="time-modal-overlay" @click.self="emit('close')">
        <div class="time-modal-content">
            <h3>{{ title || 'Adjust Time' }}</h3>

            <!-- The Dials Section -->
            <div class="dials-container">
                <!-- HOURS -->
                <div class="dial-group">
                    <button class="arrow-btn" @click="modifyTime(3600)"><span
                            class="material-icons">expand_less</span></button>

                    <input type="number" :value="hours" @input="setHours" @keyup.enter.stop="handleSave"  @focus="handleFocus"
                        @wheel.prevent="handleWheel('h', $event)" class="dial-input" min="0" />
                    <span class="dial-label">h</span>

                    <button class="arrow-btn" @click="modifyTime(-3600)"><span
                            class="material-icons">expand_more</span></button>
                </div>

                <span class="dial-separator">:</span>

                <!-- MINUTES -->
                <div class="dial-group">
                    <button class="arrow-btn" @click="modifyTime(60)"><span
                            class="material-icons">expand_less</span></button>

                    <input type="number" :value="minutes" @input="setMinutes" @keyup.enter.stop="handleSave" @focus="handleFocus"
                        @wheel.prevent="handleWheel('m', $event)" class="dial-input" min="0" max="59" />
                    <span class="dial-label">m</span>

                    <button class="arrow-btn" @click="modifyTime(-60)"><span
                            class="material-icons">expand_more</span></button>
                </div>
            </div>

            <!-- Quick Add Buttons -->
            <div class="quick-adds">
                <button @click="modifyTime(5 * 60)">+5m</button>
                <button @click="modifyTime(10 * 60)">+10m</button>
                <button @click="modifyTime(15 * 60)">+15m</button>
                <button @click="modifyTime(30 * 60)">+30m</button>
                <button @click="modifyTime(3600)">+1h</button>
                <button @click="modifyTime(7200)">+2h</button>
            </div>

            <!-- String Parser Input -->
            <div class="string-input-group">
                <label>Manual Input</label>
                <input v-model="stringInput" @blur="handleStringParse" @keyup.enter.stop="handleManualEnter"
                    placeholder="e.g. 1h 30m, 90m, 2:15" class="raw-input" />
            </div>

            <div class="actions">
                <button class="btn-cancel" @click="emit('close')">Cancel</button>
                <button class="btn-save" @click="handleSave">Apply</button>
            </div>
        </div>
    </div>
</template>

<style scoped>
.time-modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.7);
    z-index: 1000;
    display: flex;
    justify-content: center;
    align-items: center;
}

.time-modal-content {
    background: var(--bg-secondary);
    padding: 24px;
    border-radius: 12px;
    width: 320px;
    border: 1px solid var(--border-color);
    box-shadow: 0 10px 25px rgba(0, 0, 0, 0.5);
}

h3 {
    margin-top: 0;
    margin-bottom: 20px;
    text-align: center;
    color: var(--text-primary);
}

.dials-container {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 10px;
    margin-bottom: 20px;
}

.dial-group {
    display: flex;
    flex-direction: column;
    align-items: center;
    position: relative;
}

.arrow-btn {
    background: transparent;
    border: none;
    color: var(--text-secondary);
    cursor: pointer;
    padding: 4px;
}

.arrow-btn:hover {
    color: var(--accent-primary);
}

.dial-input {
    background: var(--bg-primary);
    border: 1px solid var(--border-color);
    color: var(--text-primary);
    font-size: 2rem;
    text-align: center;
    width: 70px;
    padding: 8px 0;
    border-radius: 8px;
    outline: none;
    /* Hide arrows in inputs */
    -moz-appearance: textfield;
}

.dial-input::-webkit-outer-spin-button,
.dial-input::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
}

.dial-input:focus {
    border-color: var(--accent-primary);
}

.dial-label {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--text-secondary);
    font-weight: bold;
    pointer-events: none;
}

.dial-separator {
    font-size: 2rem;
    font-weight: bold;
    padding-bottom: 20px;
}

.quick-adds {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: center;
    margin-bottom: 20px;
}

.quick-adds button {
    background: var(--bg-primary);
    border: 1px solid var(--border-color);
    color: var(--text-secondary);
    padding: 6px 10px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 0.85rem;
}

.quick-adds button:hover {
    background: rgba(255, 255, 255, 0.1);
    color: var(--text-primary);
}

.string-input-group {
    display: flex;
    flex-direction: column;
    margin-bottom: 24px;
}

.string-input-group label {
    font-size: 0.8rem;
    color: var(--text-secondary);
    margin-bottom: 4px;
}

.raw-input {
    background: var(--bg-primary);
    border: 1px solid var(--border-color);
    color: var(--text-primary);
    padding: 10px;
    border-radius: 6px;
    text-align: center;
}

.actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
}

.btn-cancel {
    background: transparent;
    color: var(--text-secondary);
    border: none;
    padding: 8px 16px;
    cursor: pointer;
}

.btn-save {
    background: var(--accent-primary);
    color: #000;
    border: none;
    padding: 8px 16px;
    border-radius: 6px;
    font-weight: bold;
    cursor: pointer;
}
</style>