<script setup lang="ts">
import { computed } from 'vue';
import { useSettingsStore, SETTINGS_SCHEMA, type SettingDefinition } from '../stores/settingsStore';
import { playSound } from '../utils/audioManager'; // --- ADD THIS

import TimeInputField from '../components/TimeInputField.vue';

const settingsStore = useSettingsStore();

// Group the flat schema array into an object like { 'General': [setting1, setting2], 'Slack Monitor': [...] }
const groupedSettings = computed(() => {
  const groups: Record<string, SettingDefinition[]> = {};
  SETTINGS_SCHEMA.forEach(setting => {
    if (!groups[setting.group]) groups[setting.group] = [];
    groups[setting.group].push(setting);
  });
  return groups;
});
</script>

<template>
  <div class="view-container">
    <div class="header">
      <h2>Settings</h2>
      <p class="subtitle">Configure Tolovity and Coach's behaviors.</p>
    </div>

    <div class="settings-content">
      <!-- Loop through each group (e.g., 'General', 'Slack Monitor') -->
      <div v-for="(settings, groupName) in groupedSettings" :key="groupName" class="settings-group">
        <h3 class="group-title">{{ groupName }}</h3>

        <div class="settings-card">
          <!-- Loop through each setting inside this group -->
          <div v-for="setting in settings" :key="setting.id" class="setting-row">

            <div class="setting-info">
              <label :for="setting.id" class="setting-label">{{ setting.label }}</label>
              <span v-if="setting.description" class="setting-desc">{{ setting.description }}</span>
            </div>

            <div class="setting-control">
              <!-- BOOLEAN: Render a modern CSS Toggle Switch -->
              <label v-if="setting.type === 'boolean'" class="toggle-switch">
                <input type="checkbox" v-model="settingsStore.config[setting.id]" :id="setting.id" />
                <span class="slider"></span>
              </label>


              <!-- 2. NEW: SELECT DROPDOWN -->
               <div v-else-if="setting.type === 'select'" class="input-with-action">
              <select  
                v-model="settingsStore.config[setting.id]"
                class="control-input"
                @change="setting.group === 'Audio' ? playSound(settingsStore.config[setting.id] as string) : null"
                >
                <option v-for="opt in setting.options" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </option>
              </select>
               <button 
                v-if="setting.group === 'Audio' && settingsStore.config[setting.id]"
                    class="action-btn-small"
                    @click="playSound(settingsStore.config[setting.id] as string)"
                    title="Preview Sound"
                >
                    <span class="material-icons">volume_up</span>
                </button>
                </div>
               <TimeInputField 
                v-else-if="setting.type === 'duration'"
                :model-value="(settingsStore.config[setting.id] as number)"
                @update:model-value="(settingsStore.config as any)[setting.id] = $event"
                :label="setting.label"
                :unit="setting.unit"
                :min="setting.min"
                :max="setting.max"
              />
              <!-- NUMBER: Render a number input with min/max -->
              <input v-else-if="setting.type === 'number'" type="number"
                v-model.number="settingsStore.config[setting.id]" :id="setting.id" :min="setting.min" :max="setting.max"
                class="control-input" />

              <!-- OTHER: time, text, password -->
              <input v-else :type="setting.type" v-model="settingsStore.config[setting.id]" :id="setting.id"
                class="control-input" />
            </div>
          </div>
        </div>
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

.header {
  margin-bottom: 30px;
}

.subtitle {
  color: var(--text-secondary);
  font-size: 0.9rem;
  margin-top: 4px;
}


.settings-content {
 
  padding-bottom: 40px;
 
}
.settings-content::-webkit-scrollbar{
  width: 6px;
  background-color: var(--bg-secondary);
}
.settings-content::-webkit-scrollbar-thumb{
  background-color: var(--text-secondary);
  width : 6px;
}

.settings-group {
  margin-bottom: 30px;
}

.group-title {
  color: var(--accent-primary);
  font-size: 0.85rem;
  text-transform: uppercase;
  letter-spacing: 1px;
  margin-bottom: 12px;
}

.settings-card {
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  overflow: hidden;
  /* Keeps child borders contained */
}

.setting-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid var(--border-color);
}

.setting-row:last-child {
  border-bottom: none;
}

.setting-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 65%;
}

.setting-label {
  font-weight: 600;
  color: var(--text-primary);
  cursor: pointer;
}

.setting-desc {
  font-size: 0.8rem;
  color: var(--text-secondary);
  line-height: 1.4;
}

.setting-control {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  width: 30%;
}

.control-input {
  width: 100%;
  padding: 8px 12px;
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  color: var(--text-primary);
  border-radius: 6px;
  outline: none;
  font-family: inherit;
  transition: border-color 0.2s;
}

.control-input:focus {
  border-color: var(--accent-primary);
}

/* Modern CSS Toggle Switch */
.toggle-switch {
  position: relative;
  display: inline-block;
  width: 44px;
  height: 24px;
  flex-shrink: 0;
}

.toggle-switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.slider {
  position: absolute;
  cursor: pointer;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: var(--bg-primary);
  border: 1px solid var(--border-color);
  transition: .4s;
  border-radius: 24px;
}

.slider:before {
  position: absolute;
  content: "";
  height: 16px;
  width: 16px;
  left: 3px;
  bottom: 3px;
  background-color: var(--text-secondary);
  transition: .4s;
  border-radius: 50%;
}

input:checked+.slider {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
}

input:checked+.slider:before {
  transform: translateX(20px);
  background-color: #000;
}


.input-with-action {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
}

.action-btn-small {
    background: var(--bg-primary);
    border: 1px solid var(--border-color);
    color: var(--accent-primary);
    border-radius: 6px;
    width: 38px;
    height: 38px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.2s;
    flex-shrink: 0;
}

.action-btn-small:hover {
    background: rgba(255, 255, 255, 0.05);
    border-color: var(--accent-primary);
}

.action-btn-small .material-icons {
    font-size: 20px;
}
</style>

<style>

.main-content:has(.settings-content) {
  padding-right: 5px !important;
  margin: 0 !important;
  color : hsl(0, 0%, 23%);
}
</style>