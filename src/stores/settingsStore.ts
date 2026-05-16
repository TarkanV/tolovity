import { defineStore } from 'pinia';
import { ref } from 'vue';
import { TimerType } from './taskStore';

// --- SCHEMA DEFINITIONS ---
// This defines the "UI Builder" rules for our settings.
export type SettingType = 'boolean' | 'number' | 'select' | 'time' | 'text' | 'password';

export interface SettingDefinition {
  id: keyof SettingsConfig; // Must match exactly with a key in SettingsConfig
  label: string;
  description?: string;
  type: SettingType;
  group: string; // Used to organize the UI into sections
  min?: number;
  max?: number;
  options?: { label: string; value: any }[];
}

// --- STATE INTERFACE ---
// This defines the actual data that gets saved and used across the app
export interface SettingsConfig {
  // General
  dayResetHour: number; // e.g., 4 for 4:00 AM
   overdueThresholdDays: number; 
  
  // Pomodoro Defaults (Stored in Minutes for easy UI editing)
  defaultTimerType: 'stopwatch' | 'pomodoro' | 'tabata';
  defaultRecurrenceType : 'none' | 'daily' | 'weekly' | 'every_x_days' | 'ghost'; 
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
   { id: 'overdueThresholdDays', label: 'Overdue Auto-Fail Threshold (Days)', description: 'Days before an overdue task is marked as failed.', type: 'number', group: 'General', min: 0 },
  // Group: Task Defaults

  { id: 'defaultTimerType', label: 'Default Timer Type', type: 'select', group: 'Task Defaults', options: [
    { label: 'Pomodoro', value: 'pomodoro'},
    { label: 'Stopwatch', value: 'stopwatch' },
    { label: 'Tabata', value: 'tabata' }

  ] },
  { id: 'defaultWorkMinutes', label: 'Default Work Session (Min)', type: 'number', group: 'Task Defaults', min: 0 },
  { id: 'defaultBreakMinutes', label: 'Default Break Duration (Min)', type: 'number', group: 'Task Defaults', min: 0 },
  { id: 'defaultRecurrenceType', label: 'Default Recurrence Type', type: 'select', group: 'Task Defaults', options: [
    
    { label: 'One Time (On Specific Date)', value: 'none' },
    { label: 'Daily', value: 'daily' },
    { label: 'Weekly', value: 'weekly' },
    { label: 'Every X Days', value: 'every_x_days' },
  ]
  },

  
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
    overdueThresholdDays: 1,
    defaultTimerType: 'pomodoro',
    defaultWorkMinutes: 25,
    defaultBreakMinutes: 5,
    defaultRecurrenceType: 'none',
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