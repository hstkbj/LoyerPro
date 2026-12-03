import { makeCollection } from './collection';
import type { Intervention, Meter, MeterReading, PropertyApplication, PropertyInspection } from '../../types';

export const inspectionService = makeCollection<PropertyInspection>('property_inspections', 'loyerpro_data_inspections');
export const interventionService = makeCollection<Intervention>('interventions', 'loyerpro_data_interventions');
export const meterService = makeCollection<Meter>('meters', 'loyerpro_data_meters');
export const meterReadingService = makeCollection<MeterReading>('meter_readings', 'loyerpro_data_meter_readings');
// Candidatures : lecture/édition par le propriétaire ; l'insertion publique passe par applicationService.apply.
export const applicationService = makeCollection<PropertyApplication>('property_applications', 'loyerpro_data_applications');
