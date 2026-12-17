import { createContext, useContext } from 'react';

/** The photos a refused send already had, by the id its values carry: «Corregir» shows them again instead of an empty field. */
export const KeptPhotosContext = createContext<Readonly<Record<string, string>>>({});
export const useKeptPhotos = (): Readonly<Record<string, string>> => useContext(KeptPhotosContext);
