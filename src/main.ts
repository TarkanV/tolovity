import { createApp } from "vue";
import App from "./App.vue";

import './main.css';

import { createPinia } from 'pinia'; // 1. Import Pinia's creator
import piniaPluginPersistedState from 'pinia-plugin-persistedstate'; 

const pinia = createPinia();
pinia.use(piniaPluginPersistedState);

const app = createApp(App);
app.use(pinia);
app.mount("#app");


