"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.upperCaseUnderScore = void 0;
// utility function to generate key from name
const upperCaseUnderScore = (name) => {
    return name.trim().toUpperCase().replace(/\s+/g, "_");
};
exports.upperCaseUnderScore = upperCaseUnderScore;
