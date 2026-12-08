// Dependências comuns das fábricas de ações do DataProvider: o cliente do
// banco e os setters de estado chegam por parâmetro, então cada módulo de ação
// não conhece React nem o singleton do Supabase.
import type { Dispatch, SetStateAction } from 'react';
import type { supabase } from '../../supabase';

export type DataClient = typeof supabase;

export type StateSetter<T> = Dispatch<SetStateAction<T>>;

export type LogDataEvent = (
  name: string,
  screen: string,
  metadata?: Record<string, string | number | boolean>
) => void;
