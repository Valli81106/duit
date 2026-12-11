import { createContext, useContext } from "react";
export const DataResetContext = createContext(() => {});
export const useDataReset = () => useContext(DataResetContext);
