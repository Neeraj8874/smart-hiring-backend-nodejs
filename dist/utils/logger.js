"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.error = exports.log = void 0;
const log = (...args) => console.log(new Date().toISOString(), ...args);
exports.log = log;
const error = (...args) => console.error(new Date().toISOString(), ...args);
exports.error = error;
