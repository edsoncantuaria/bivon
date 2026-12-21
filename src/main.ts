import "./styles/base.css";
import "./styles/stage.css";
import "./styles/app.css";
import "./styles/channels.css";
import "./styles/landing.css";
import "./styles/auth.css";
import { mount } from "svelte";
import App from "./App.svelte";

const target = document.getElementById("app");
if (target) mount(App, { target });
