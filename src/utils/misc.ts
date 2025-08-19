// utility function to generate key from name
export const upperCaseUnderScore = (name: string): string => {
    return name.trim().toUpperCase().replace(/\s+/g, "_");
};