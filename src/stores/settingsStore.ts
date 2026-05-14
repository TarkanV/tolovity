import { defineStore } from 'pinia';
import { ref } from 'vue';

// --- SCHEMA DEFINITIONS ---
// This defines the "UI Builder" rules for our settings.
export type SettingType = 'boolean' | 'number' | 'time' | 'text' | 'password';

export interface SettingDefinition {
  id: keyof SettingsConfig; // Must match exactly with a key in SettingsConfig
  label: string;
  description?: string;
  type: SettingType;
  group: string; // Used to organize the UI into sections
  min?: number;
  max?: number;
  
}

// --- STATE INTERFACE ---
// This defines the actual data that gets saved and used across the app
export interface SettingsConfig {
  // General
  dayResetHour: number; // e.g., 4 for 4:00 AM
  
  // Pomodoro Defaults (Stored in Minutes for easy UI editing)
  defaultWorkMinutes: number;
  defaultBreakMinutes: number;
  
  // Slack Monitor
  slackMonitorStartTime: string; // e.g., "09:00"
  slackMonitorEndTime: string;   // e.g., "17:00"
  slackToleranceMinutes: number; // e.g., 1

  //Break
  countBreakTimeInTask: boolean;
  
  // Accountability & AI
  enableSurvey: boolean;
  aiApiKey: string;
}

// --- THE SCHEMA (The UI Blueprint) ---
// To add a new setting later, just add an object here and a key in SettingsConfig!
export const SETTINGS_SCHEMA: SettingDefinition[] =[
  // Group: General
  { id: 'dayResetHour', label: 'Day Reset Hour (24h)', description: 'At what hour does "Today" become "Yesterday"?', type: 'number', group: 'General', min: 0, max: 23 },
  
  // Group: Task Defaults
  { id: 'defaultWorkMinutes', label: 'Default Work Session (Min)', type: 'number', group: 'Task Defaults', min: 0 },
  { id: 'defaultBreakMinutes', label: 'Default Break Duration (Min)', type: 'number', group: 'Task Defaults', min: 0 },
  { id: 'countBreakTimeInTask', label: 'Count Breaks in Task Time', description: 'If enabled, break durations add to your total time spent on the task.', type: 'boolean', group: 'Task Defaults' },
  // Group: Slack Monitor
  { id: 'slackMonitorStartTime', label: 'Monitor Start Time', description: 'When should Coach start watching you?', type: 'time', group: 'Slack Monitor' },
  { id: 'slackMonitorEndTime', label: 'Monitor End Time', description: 'When does your workday end?', type: 'time', group: 'Slack Monitor' },
  { id: 'slackToleranceMinutes', label: 'Slack Tolerance (Min)', description: 'How long can you be idle before being harassed?', type: 'number', group: 'Slack Monitor', min: 1 },
  
  // Group: Accountability & AI
  { id: 'enableSurvey', label: 'Enable Daily Survey', description: 'Prompt a review of your completed/failed tasks at the end of the day.', type: 'boolean', group: 'Accountability & AI' },
  { id: 'aiApiKey', label: 'AI API Key (Placeholder)', description: 'For dynamic Coach roasts.', type: 'password', group: 'Accountability & AI' },
];

export const useSettingsStore = defineStore('settings', () => {
  // --- STATE ---
  
  // The master toggle for the Slack Monitor (Used in the Top Bar)
  const isSlackMonitorActive = ref(false);

  // The actual configuration data. These are the default values on first load.
  const config = ref<SettingsConfig>({
    dayResetHour: 4,
    defaultWorkMinutes: 25,
    defaultBreakMinutes: 5,
    slackMonitorStartTime: "09:00",
    slackMonitorEndTime: "17:00",
    slackToleranceMinutes: 1,
    countBreakTimeInTask: false,
    enableSurvey: true,
    aiApiKey: ""
  });

  // --- ACTIONS ---
  function toggleSlackMonitor() {
    isSlackMonitorActive.value = !isSlackMonitorActive.value;
  }

  // --- GETTERS (Helpers for other components) ---
  // If taskStore asks for default work seconds, we convert the minutes here
  function getDefaultWorkSeconds() { return config.value.defaultWorkMinutes * 60; }
  function getDefaultBreakSeconds() { return config.value.defaultBreakMinutes * 60; }

  return {
    isSlackMonitorActive,
    config,
    toggleSlackMonitor,
    getDefaultWorkSeconds,
    getDefaultBreakSeconds
  };
}, {
  persist: true // Saves EVERYTHING (isSlackMonitorActive and config) to local storage
});