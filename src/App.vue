<script setup lang="ts">
import { shallowRef } from "vue";
import CoachBubbleView from './views/CoachBubbleView.vue'; 

//import { invoke } from "@tauri-apps/api/core";

//import { useSettingsStore } from "./stores/settingsStore";

import  ActivitiesView  from './views/ActivitiesView.vue';
import PlannerView from './views/PlannerView.vue';

import  TimelineView  from './views/TimelineView.vue';
import  SettingsView from "./views/SettingsView.vue";
import GlobalDialog from "./components/GlobalDialog.vue";
import PomodoroModal from './components/PomodoroModal.vue';


const isCoachWindow = window.location.hash === '#coach';



const activeView = shallowRef(ActivitiesView);

const views = {
  activities: ActivitiesView,
  planner: PlannerView,
  timeline: TimelineView,
  settings: SettingsView,
  
}


//const appName = ref('Tolovity');
//const settingsStores = useSettingsStore();



</script>

<template>
  <!-- PATH A: The Coach Bubble Window -->
  <div v-if="isCoachWindow" class="coach-root">
    <CoachBubbleView />
  </div>

   <!-- PATH B: The Main App Window -->
  <div v-else class="app-container">
    <nav class="sidebar">
      <div class="sidebar-header">
        <h2 class="logo">Tolovity</h2>
        <ul class="nav-links">
          <li>
            <a href="#" @click="activeView=views.activities">
              <span class="material-icons">checklist</span>
              <span>Activities</span>
            </a>
          </li>
          <li>
          <a href="#" @click="activeView = views.planner">
            <span class="material-icons">event_note</span>
            <span>Planner</span>
          </a>
        </li>
           <li>
            <a href="#" @click="activeView=views.timeline">
              <span class="material-icons">bar_chart</span>
              <span>Timeline</span>
            </a>
          </li>
          <li>
            <a href="#" @click="activeView=views.settings">
              <span class="material-icons">settings</span>
              <span>Settings</span>
            </a>
          </li>

        </ul>
      </div>
    </nav>
    <main class="main-content">
      <component :is="activeView"/>
    </main>

     <GlobalDialog />
     <PomodoroModal />
  </div>
</template>

<style scoped>
  .app-container{
    display: flex;
    height: 100vh;
    width: 100vw;
  }
  .sidebar {
    width: 240px;
    background-color: var(--bg-secondary);
    padding: 20px;
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--border-color);
  }
  .sidebar-header {
    margin-bottom: 40px;
  }

  .logo {
    color: var(--text-primary);
    text-align: center;
  }

  .nav-links {
    list-style: none;
  }

  .nav-links li a {
    display: flex;
    align-items: center;
    padding: 12px;
    border-radius: 8px;
    text-decoration: none;
    color: var(--text-secondary);
    font-weight: 500;
    transition: background-color 0.2s, color 0.2s;
  }

  .nav-links li a:hover {
    background-color: var(--accent-primary);
    color: var(--bg-primary);
  }

  .nav-links .material-icons {
    margin-right: 16px;
  }

  .main-content {
      flex-grow: 1;
      height: 100vh;
      overflow-y: auto; /* The scrollbar lives here, at the edge */
      padding: 0;       /* REMOVE padding from here */
  }

  .main-content > * {
    padding: 40px;
    padding-top: 16px;
    min-height: 100%;
    box-sizing: border-box;
  
  }


  

  


</style>

<style>


  .coach-root {
  background: transparent !important;
  height: 100vh;
  width: 100vw;
  overflow: hidden;
  /* Allows the user to click-and-drag the bubble anywhere */
  --tauri-drag-region: true; 
}

  /* Ensure the body is transparent too (Global CSS) */
  html, body {
    background: transparent !important;
  }



  
</style>