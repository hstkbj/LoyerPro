import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { propertyService } from '../../../services/properties/propertyService';
import { storageService } from '../../../services/storage/storageService';
import { Input } from '../../../components/ui/Input';
import { MoneyInput } from '../../../components/ui/MoneyInput';
import { getSupabase } from '../../../services/supabase/client';
import { Button } from '../../../components/ui/Button';
import {
  PROPERTY_TYPES,
  USAGE_CATEGORIES,
  PROPERTY_CONDITIONS,
  AMENITIES,
  METER_AVAILABILITY_OPTIONS,
  EQUIPMENT_AVAILABILITY_OPTIONS,
  PROPERTY_ACCESSIBILITY_OPTIONS,
  typesOf,
  usagesOf,
} from '../../../lib/catalog';
import { useGeo } from '../../../contexts/GeoContext';
import type {
  PropertyType,
  PropertyStatus,
  RentalType,
  UsageCategory,
  PropertyCondition,
  MeterAvailability,
  EquipmentAvailability,
  PropertyAccessibility,
} from '../../../types';
import { ArrowLeft, ArrowRight, UploadCloud, X, Check, Building, MapPin, Video, Globe, EyeOff, Star } from 'lucide-react';

const STEPS = ['Bien', 'Détails', 'Photos', 'Publication'] as const;
const CITIES = ['Cotonou', 'Abomey-Calavi', 'Porto-Novo', 'Ouidah', 'Parakou', 'Bohicon', 'Autre'];

const selectClass =
  'flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20';
const labelClass = 'block text-xs font-semibold uppercase tracking-wider text-slate-700';

export function PropertyFormPage() {
  const navigate = useNavigate();
  const location = useLocation();
  // Le même formulaire sert à l'équipe Daheemo pour les biens confiés en Gestion.
  const fromAdmin = location.pathname.startsWith('/superadmin');
  const fromManager = location.pathname.startsWith('/gestion');
  const fromAgent = location.pathname.startsWith('/agent');
  const fromStaff = fromAdmin || fromManager;
  // Seuls l'équipe Daheemo et les agents publient sur le site : le propriétaire confie son bien (Piloth / Mandah).
  const canPublish = fromStaff || fromAgent;
  const { id } = useParams<{ id: string }>();
  const staffBase = fromManager ? '/gestion' : '/superadmin/gestion';
  const backPath = fromStaff ? (id ? `${staffBase}/${id}` : staffBase) : fromAgent ? '/agent' : '/dashboard/properties';
  const isEditing = Boolean(id);
  const { formatPrice } = useGeo();

  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(isEditing);
  const [error, setError] = useState('');

  const [title, setTitle] = useState('');
  const [types, setTypes] = useState<PropertyType[]>(['Appartement']);
  const [usages, setUsages] = useState<UsageCategory[]>(['residential']);
  const [condition, setCondition] = useState<PropertyCondition | ''>('');
  const [status, setStatus] = useState<PropertyStatus>('available');
  const [rentalType, setRentalType] = useState<RentalType>('long_term');
  const [price, setPrice] = useState('');
  const [chargesAmount, setChargesAmount] = useState('');
  const [leaseMonths, setLeaseMonths] = useState('12');
  const [availableFrom, setAvailableFrom] = useState('');
  const [city, setCity] = useState('Cotonou');
  const [neighborhood, setNeighborhood] = useState('');
  const [address, setAddress] = useState('');
  const [rooms, setRooms] = useState('');
  const [bedrooms, setBedrooms] = useState('');
  const [livingRooms, setLivingRooms] = useState('');
  const [bathrooms, setBathrooms] = useState('');
  const [surface, setSurface] = useState('');
  const [description, setDescription] = useState('');
  const [conditions, setConditions] = useState('');
  const [depositMonths, setDepositMonths] = useState('');
  const [advanceMonths, setAdvanceMonths] = useState('');
  const [commissionMonths, setCommissionMonths] = useState('');
  const [utilitiesDeposit, setUtilitiesDeposit] = useState('');
  const [specialUsage, setSpecialUsage] = useState('');
  const [householdCount, setHouseholdCount] = useState('');
  const [floorNumber, setFloorNumber] = useState('');
  const [householdsPerFloor, setHouseholdsPerFloor] = useState('');
  const [waterMeterType, setWaterMeterType] = useState<MeterAvailability | ''>('');
  const [electricityMeterType, setElectricityMeterType] = useState<MeterAvailability | ''>('');
  const [airConditioningStatus, setAirConditioningStatus] = useState<EquipmentAvailability | ''>('');
  const [fanStatus, setFanStatus] = useState<EquipmentAvailability | ''>('');
  const [garageCapacity, setGarageCapacity] = useState('');
  const [vehicleAccess, setVehicleAccess] = useState<boolean | null>(false);
  const [secureMotorcycleAccess, setSecureMotorcycleAccess] = useState<boolean | null>(false);
  const [accessibility, setAccessibility] = useState<PropertyAccessibility | ''>('');
  const [visitFeeAmount, setVisitFeeAmount] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [owners, setOwners] = useState<{ id: string; full_name: string; phone?: string }[]>([]);
  const [amenities, setAmenities] = useState<string[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [videos, setVideos] = useState<string[]>([]);
  const [isPublished, setIsPublished] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    async function loadExisting() {
      if (!id) return;
      try {
        const f = await propertyService.getPropertyById(id);
        if (f) {
          setTitle(f.title);
          setTypes(typesOf(f) as PropertyType[]);
          setUsages(usagesOf(f));
          setCondition((f.property_condition as PropertyCondition) || '');
          setStatus(f.status);
          setRentalType(f.rental_type || 'long_term');
          setPrice(String(Math.round(f.price)));
          setChargesAmount(f.charges_amount ? String(Math.round(f.charges_amount)) : '');
          setLeaseMonths(f.lease_duration_months ? String(f.lease_duration_months) : '');
          setAvailableFrom(f.available_from || '');
          setCity(f.city);
          setNeighborhood(f.neighborhood || '');
          setAddress(f.address || '');
          setRooms(f.rooms ? String(f.rooms) : '');
          setBedrooms(f.bedrooms ? String(f.bedrooms) : '');
          setLivingRooms(f.living_rooms ? String(f.living_rooms) : '');
          setBathrooms(f.bathrooms ? String(f.bathrooms) : '');
          setDepositMonths(f.deposit_months ? String(f.deposit_months) : '');
          setAdvanceMonths(f.advance_months ? String(f.advance_months) : '');
          setCommissionMonths(f.commission_months ? String(f.commission_months) : '');
          setUtilitiesDeposit(f.utilities_deposit ? String(f.utilities_deposit) : '');
          setSpecialUsage(f.special_usage || '');
          setHouseholdCount(f.household_count == null ? '' : String(f.household_count));
          setFloorNumber(f.floor_number == null ? '' : String(f.floor_number));
          setHouseholdsPerFloor(f.households_per_floor == null ? '' : String(f.households_per_floor));
          setWaterMeterType(f.water_meter_type || '');
          setElectricityMeterType(f.electricity_meter_type || '');
          setAirConditioningStatus(f.air_conditioning_status || '');
          setFanStatus(f.fan_status || '');
          setGarageCapacity(f.garage_capacity == null ? '' : String(f.garage_capacity));
          setVehicleAccess(f.vehicle_access ?? null);
          setSecureMotorcycleAccess(f.secure_motorcycle_access ?? null);
          setAccessibility(f.accessibility || '');
          setVisitFeeAmount(f.visit_fee_amount == null ? '' : String(f.visit_fee_amount));
          setSurface(f.surface ? String(f.surface) : '');
          setDescription(f.description || '');
          setConditions(f.conditions || '');
          setAmenities(f.amenities || []);
          setPhotos(f.photos || []);
          setVideos(f.videos || []);
          setIsPublished(Boolean(f.published));
        }
      } catch (err) {
        console.error('Error fetching property:', err);
      } finally {
        setFetching(false);
      }
    }
    loadExisting();
  }, [id]);

  // Équipe Daheemo : choix du propriétaire du bien à la création.
  useEffect(() => {
    if (!fromStaff || isEditing) return;
    const supabase = getSupabase();
    if (!supabase) return;
    const loadOwners = async () => {
      if (fromManager) {
        const { data: properties, error: propertyError } = await supabase
          .from('properties')
          .select('user_id')
          .eq('management_mode', 'managed');
        if (propertyError) {
          setError(propertyError.message);
          return;
        }
        const ownerIds = [...new Set((properties || []).map((property) => property.user_id))];
        if (ownerIds.length === 0) {
          setOwners([]);
          setOwnerId('');
          return;
        }
        const { data, error: ownersError } = await supabase
          .from('profiles')
          .select('id, full_name, phone')
          .in('id', ownerIds)
          .order('full_name');
        if (ownersError) {
          setError(ownersError.message);
          return;
        }
        const list = (data || []) as { id: string; full_name: string; phone?: string }[];
        setOwners(list);
        setOwnerId((current) => list.some((owner) => owner.id === current) ? current : list[0]?.id || '');
        return;
      }
      const { data, error: ownersError } = await supabase
        .from('profiles')
        .select('id, full_name, phone')
        .in('role', ['owner', 'agency'])
        .order('full_name');
      if (ownersError) setError(ownersError.message);
      setOwners((data || []) as any);
    };
    loadOwners().catch((loadError: Error) => setError(loadError.message));
  }, [fromStaff, fromManager, isEditing]);

  // Brouillon local (nouvelle annonce) : rien n'est perdu en revenant en arrière ou en rechargeant la page.
  const DRAFT_KEY = 'daheemo_property_form_draft';
  const draftReady = React.useRef(false);
  useEffect(() => {
    if (isEditing) { draftReady.current = true; return; }
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d.title !== undefined) setTitle(d.title);
        if (d.types) setTypes(d.types);
        if (d.usages) setUsages(d.usages);
        if (d.condition !== undefined) setCondition(d.condition);
        if (d.status) setStatus(d.status);
        if (d.rentalType) setRentalType(d.rentalType);
        if (d.price !== undefined) setPrice(d.price);
        if (d.chargesAmount !== undefined) setChargesAmount(d.chargesAmount);
        if (d.leaseMonths !== undefined) setLeaseMonths(d.leaseMonths);
        if (d.availableFrom !== undefined) setAvailableFrom(d.availableFrom);
        if (d.city) setCity(d.city);
        if (d.neighborhood !== undefined) setNeighborhood(d.neighborhood);
        if (d.address !== undefined) setAddress(d.address);
        if (d.rooms !== undefined) setRooms(d.rooms);
        if (d.bedrooms !== undefined) setBedrooms(d.bedrooms);
        if (d.livingRooms !== undefined) setLivingRooms(d.livingRooms);
        if (d.bathrooms !== undefined) setBathrooms(d.bathrooms);
        if (d.surface !== undefined) setSurface(d.surface);
        if (d.description !== undefined) setDescription(d.description);
        if (d.conditions !== undefined) setConditions(d.conditions);
        if (d.depositMonths !== undefined) setDepositMonths(d.depositMonths);
        if (d.advanceMonths !== undefined) setAdvanceMonths(d.advanceMonths);
        if (d.commissionMonths !== undefined) setCommissionMonths(d.commissionMonths);
        if (d.utilitiesDeposit !== undefined) setUtilitiesDeposit(d.utilitiesDeposit);
        if (d.specialUsage !== undefined) setSpecialUsage(d.specialUsage);
        if (d.householdCount !== undefined) setHouseholdCount(d.householdCount);
        if (d.floorNumber !== undefined) setFloorNumber(d.floorNumber);
        if (d.householdsPerFloor !== undefined) setHouseholdsPerFloor(d.householdsPerFloor);
        if (d.waterMeterType !== undefined) setWaterMeterType(d.waterMeterType);
        if (d.electricityMeterType !== undefined) setElectricityMeterType(d.electricityMeterType);
        if (d.airConditioningStatus !== undefined) setAirConditioningStatus(d.airConditioningStatus);
        if (d.fanStatus !== undefined) setFanStatus(d.fanStatus);
        if (d.garageCapacity !== undefined) setGarageCapacity(d.garageCapacity);
        if (d.vehicleAccess !== undefined) setVehicleAccess(d.vehicleAccess === null ? null : Boolean(d.vehicleAccess));
        if (d.secureMotorcycleAccess !== undefined) setSecureMotorcycleAccess(d.secureMotorcycleAccess === null ? null : Boolean(d.secureMotorcycleAccess));
        if (d.accessibility !== undefined) setAccessibility(d.accessibility);
        if (d.visitFeeAmount !== undefined) setVisitFeeAmount(d.visitFeeAmount);
        if (d.amenities) setAmenities(d.amenities);
        if (d.photos) setPhotos(d.photos);
        if (d.videos) setVideos(d.videos);
        if (d.ownerId) setOwnerId(d.ownerId);
        if (typeof d.step === 'number') setStep(d.step);
      }
    } catch { /* stockage indisponible : on continue sans brouillon local */ }
    draftReady.current = true;
  }, [isEditing]);
  useEffect(() => {
    if (isEditing || !draftReady.current) return;
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({
        step, title, types, usages, condition, status, rentalType, price, chargesAmount, leaseMonths, availableFrom, city,
        neighborhood, address, rooms, bedrooms, livingRooms, bathrooms, surface, description, conditions, depositMonths,
        advanceMonths, commissionMonths, utilitiesDeposit, specialUsage, amenities, photos, videos, ownerId,
        householdCount, floorNumber, householdsPerFloor, waterMeterType, electricityMeterType,
        airConditioningStatus, fanStatus, garageCapacity, vehicleAccess, secureMotorcycleAccess,
        accessibility, visitFeeAmount,
      }));
    } catch { /* quota atteint : ignoré */ }
  });

  const makeCover = (idx: number) => setPhotos((p) => [p[idx], ...p.filter((_, i) => i !== idx)]);

  const toggleAmenity = (item: string) =>
    setAmenities((a) => (a.includes(item) ? a.filter((x) => x !== item) : [...a, item]));

  const toggleType = (t: PropertyType, defaultUsage: UsageCategory) => {
    setTypes((cur) => {
      if (cur.includes(t)) return cur.filter((x) => x !== t);
      return [...cur, t];
    });
    // Coche l'usage habituel du type choisi (sans jamais en retirer un).
    setUsages((cur) => (cur.includes(defaultUsage) ? cur : [...cur, defaultUsage]));
  };
  const toggleUsage = (u: UsageCategory) =>
    setUsages((cur) => (cur.includes(u) ? cur.filter((x) => x !== u) : [...cur, u]));

  const uploadPhotos = async (list: File[]) => {
    const images = list.filter((f) => f.type.startsWith('image/'));
    if (images.length === 0) return;
    setUploading(true);
    setError('');
    try {
      // Plusieurs photos choisies d'un coup : envoi par lots de 3 en parallèle, ordre conservé.
      const urls: string[] = new Array(images.length).fill('');
      let failed = 0;
      for (let i = 0; i < images.length; i += 3) {
        await Promise.all(
          images.slice(i, i + 3).map(async (file, k) => {
            try { urls[i + k] = await storageService.uploadPropertyPhoto(file); } catch { failed++; }
          })
        );
      }
      const ok = urls.filter(Boolean);
      setPhotos((p) => [...p, ...ok]);
      if (failed) setError(`${failed} photo(s) n'ont pas pu être envoyées. Réessayez avec celles-ci.`);
    } finally {
      setUploading(false);
    }
  };

  const handlePhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    e.target.value = '';
    await uploadPhotos(files);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (uploading) return;
    await uploadPhotos(Array.from(e.dataTransfer.files) as File[]);
  };

  const handleVideos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    setError('');
    try {
      const urls: string[] = [];
      for (const file of Array.from(files) as File[]) urls.push(await storageService.uploadPropertyVideo(file));
      setVideos((v) => [...v, ...urls]);
    } catch (err: any) {
      setError(err.message || 'Erreur lors du chargement de la vidéo');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const validateStep = (n: number, validatePublication = false): string => {
    if (n === 0) {
      if (!title.trim()) return "Indiquez le titre de l'annonce.";
      if (types.length === 0) return 'Choisissez au moins un type de bien.';
      if (usages.length === 0) return 'Choisissez au moins un usage.';
      if (!city.trim()) return 'Indiquez la ville.';
      if (fromStaff && !isEditing && !ownerId) return 'Choisissez le propriétaire de ce bien.';
    }
    if (n === 1) {
      if (!price || Number(price) <= 0) return 'Indiquez un loyer supérieur à 0.';
      if (validatePublication) {
        if (hasStructureDetails && (!householdCount || !floorNumber || !householdsPerFloor)) {
          return 'Complétez la structure du bien : nombre de ménages, niveau et ménages par niveau.';
        }
        if (!waterMeterType || !electricityMeterType || !airConditioningStatus || !fanStatus || garageCapacity === '') {
          return 'Précisez les compteurs d’eau et d’électricité, la climatisation, les brasseurs et le garage (ou sélectionnez « Non concerné »).';
        }
        if (!accessibility) return 'Indiquez le niveau d’accessibilité du bien.';
        if (visitFeeAmount === '') return 'Indiquez les frais de visite ou sélectionnez « Aucun frais ».';
      }
    }
    return '';
  };

  const next = () => {
    const msg = validateStep(step);
    if (msg) return setError(msg);
    setError('');
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  /** publish : true = en ligne, false = brouillon (invisible du public). */
  const save = async (publish: boolean) => {
    const asDraft = !publish;
    for (let n = 0; n <= 1; n++) {
      // Publier = enregistrer et mettre en ligne directement : les détails facultatifs ne bloquent plus la publication.
      const msg = validateStep(n);
      if (msg) {
        setStep(n);
        return setError(msg);
      }
    }
    setLoading(true);
    setError('');
    try {
      const payload = {
        title: title.trim(),
        type: types[0],
        types,
        usage_categories: usages,
        property_condition: condition || null,
        status,
        rental_type: rentalType,
        usage_category: usages[0],
        price: Number(price),
        charges_amount: chargesAmount ? Number(chargesAmount) : 0,
        lease_duration_months: leaseMonths ? Number(leaseMonths) : undefined,
        available_from: availableFrom || undefined,
        city: city.trim(),
        neighborhood: neighborhood.trim() || undefined,
        address: address.trim() || undefined,
        rooms: rooms ? Number(rooms) : undefined,
        bedrooms: Number(bedrooms) || 0,
        living_rooms: livingRooms ? Number(livingRooms) : null,
        bathrooms: Number(bathrooms) || 0,
        deposit_months: depositMonths ? Number(depositMonths) : null,
        advance_months: advanceMonths ? Number(advanceMonths) : null,
        commission_months: commissionMonths ? Number(commissionMonths) : null,
        utilities_deposit: utilitiesDeposit ? Number(utilitiesDeposit) : null,
        special_usage: usages.includes('special') && specialUsage.trim() ? specialUsage.trim() : null,
        household_count: hasStructureDetails && householdCount ? Number(householdCount) : null,
        floor_number: hasStructureDetails && floorNumber !== '' ? Number(floorNumber) : null,
        households_per_floor: hasStructureDetails && householdsPerFloor ? Number(householdsPerFloor) : null,
        water_meter_type: waterMeterType || null,
        electricity_meter_type: electricityMeterType || null,
        air_conditioning_status: airConditioningStatus || null,
        fan_status: fanStatus || null,
        garage_capacity: garageCapacity === '' ? null : Number(garageCapacity),
        vehicle_access: vehicleAccess,
        secure_motorcycle_access: secureMotorcycleAccess,
        accessibility: accessibility || null,
        visit_fee_amount: visitFeeAmount === '' ? null : Number(visitFeeAmount),
        surface: surface ? Number(surface) : undefined,
        description: description.trim() || undefined,
        conditions: conditions.trim() || undefined,
        amenities,
        photos,
        videos,
        is_draft: canPublish ? asDraft : !isPublished,
        // Un brouillon n'est jamais visible sur le site public.
        is_published: canPublish ? publish : isPublished,
      };
      if (isEditing && id) await propertyService.updateProperty(id, payload);
      else {
        // Équipe Daheemo : le bien est créé au nom du propriétaire choisi, en gestion confiée.
        await propertyService.createProperty(fromStaff ? { ...payload, user_id: ownerId, management_mode: 'managed' } as any : payload);
        try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignoré */ }
      }
      navigate(backPath);
    } catch (err: any) {
      console.error('Save failed:', err);
      setError(err.message || "Une erreur est survenue lors de l'enregistrement.");
    } finally {
      setLoading(false);
    }
  };

  if (fetching) {
    return <div className="mx-auto max-w-3xl py-12 text-center text-xs text-slate-500">Chargement des données du bien...</div>;
  }

  const priceNum = Number(price) || 0;
  const chargesNum = Number(chargesAmount) || 0;
  const hasStructureDetails = types.some((type) => ['Appartement', 'Maison personnelle', 'Immeuble'].includes(type));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(backPath)} aria-label="Retour" className="rounded p-1 text-slate-400 hover:text-slate-900">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">{isEditing ? 'Modifier le bien' : 'Publier un bien'}</h1>
          <p className="text-xs text-slate-500">Quatre étapes, avec un aperçu de l'annonce en direct.</p>
        </div>
      </div>

      {/* Étapes */}
      <ol className="grid grid-cols-4 gap-2" aria-label="Étapes">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => (i <= step ? setStep(i) : undefined)}
              aria-current={i === step ? 'step' : undefined}
              className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                i === step ? 'border-brand-600 bg-brand-50 text-brand-800' : i < step ? 'border-slate-200 bg-white text-slate-700' : 'border-slate-200 bg-slate-50 text-slate-400'
              }`}
            >
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${i <= step ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-500'}`}>
                {i < step ? <Check className="h-3 w-3" /> : i + 1}
              </span>
              <span className="truncate">{label}</span>
            </button>
          </li>
        ))}
      </ol>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (step < STEPS.length - 1) next();
            else if (isEditing) save(isPublished);
          }}
          className="space-y-5"
        >
          <div className="space-y-4 rounded-md border border-slate-200 bg-white p-5 shadow-xs">
            {step === 0 && (
              <>
                {fromStaff && !isEditing && (
                  <div className="space-y-1.5">
                    <label htmlFor="pf-owner" className={labelClass}>Propriétaire du bien <span className="text-rose-500">*</span></label>
                    <select id="pf-owner" value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className={selectClass}>
                      <option value="">Choisir le propriétaire…</option>
                      {owners.map((o) => <option key={o.id} value={o.id}>{o.full_name}{o.phone ? ` — ${o.phone}` : ''}</option>)}
                    </select>
                  </div>
                )}
                <Input label="Titre de l'annonce" required placeholder="ex. Appartement 3 pièces meublé à Cadjehoun" value={title} onChange={(e) => setTitle(e.target.value)} />
                <div className="space-y-1.5">
                  <span className={labelClass}>Type de bien <span className="font-normal normal-case text-slate-500">(un ou plusieurs)</span></span>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {PROPERTY_TYPES.map((t) => {
                      const on = types.includes(t.type);
                      return (
                        <button
                          key={t.type}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggleType(t.type, t.usage)}
                          className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-300 hover:bg-brand-50'}`}
                        >
                          {on && <Check className="mr-1 inline h-3 w-3" />}{t.type}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <span className={labelClass}>Usage <span className="font-normal normal-case text-slate-500">(un ou plusieurs)</span></span>
                  <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                    {USAGE_CATEGORIES.map((u) => {
                      const on = usages.includes(u.id);
                      return (
                        <button
                          key={u.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggleUsage(u.id)}
                          className={`rounded-lg border px-3 py-2.5 text-center text-xs font-semibold transition-colors ${on ? 'border-brand-600 bg-brand-50 text-brand-800 ring-1 ring-brand-600' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-300 hover:bg-brand-50'}`}
                        >
                          {u.label}
                          <span className="mt-0.5 block text-[10px] font-normal text-slate-500">{u.hint}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                {usages.includes('special') && (
                  <Input label="Précisez l'usage spécial" placeholder="ex. Église, salle de prière…" value={specialUsage} onChange={(e) => setSpecialUsage(e.target.value)} />
                )}
                <div className="space-y-1.5">
                  <span className={labelClass}>État du bien</span>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {PROPERTY_CONDITIONS.map((c) => {
                      const on = condition === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setCondition(on ? '' : c.id)}
                          className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-300 hover:bg-brand-50'}`}
                        >
                          {c.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="pf-city" className={labelClass}>Ville <span className="text-rose-500">*</span></label>
                    <select id="pf-city" value={city} onChange={(e) => setCity(e.target.value)} className={selectClass}>
                      {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <Input label="Quartier / repère" placeholder="ex. Haie Vive, Akpakpa" value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} />
                </div>
                <Input label="Adresse précise / accès" placeholder="ex. Rue 241, après la pharmacie" value={address} onChange={(e) => setAddress(e.target.value)} />
              </>
            )}

            {step === 1 && (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="pf-rental" className={labelClass}>Type de location</label>
                    <select id="pf-rental" value={rentalType} onChange={(e) => setRentalType(e.target.value as RentalType)} className={selectClass}>
                      <option value="long_term">Longue durée</option>
                      <option value="seasonal">Saisonnière</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="pf-status" className={labelClass}>Statut actuel</label>
                    <select id="pf-status" value={status} onChange={(e) => setStatus(e.target.value as PropertyStatus)} className={selectClass}>
                      <option value="available">Disponible</option>
                      <option value="rented">Déjà loué</option>
                      <option value="maintenance">En travaux</option>
                    </select>
                  </div>
                  <MoneyInput label="Loyer mensuel (FCFA)" required placeholder="ex. 1 100 000" value={price} onValueChange={setPrice} />
                  <MoneyInput label="Charges mensuelles (FCFA)" helperText="Laissez vide si aucune" value={chargesAmount} onValueChange={setChargesAmount} />
                  <Input label="Durée de bail souhaitée (mois)" type="number" min="1" value={leaseMonths} onChange={(e) => setLeaseMonths(e.target.value)} />
                  <Input label="Disponible à partir du" type="date" value={availableFrom} onChange={(e) => setAvailableFrom(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <span className={labelClass}>Pièces du bien <span className="font-normal normal-case text-slate-500">(tous les champs sont facultatifs)</span></span>
                  <div className="grid grid-cols-3 gap-3">
                    <Input label="Chambres" type="number" min="0" placeholder="ex. 3" value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} />
                    <Input label="Salons" type="number" min="0" placeholder="ex. 1" value={livingRooms} onChange={(e) => setLivingRooms(e.target.value)} />
                    <Input label="Pièces (total)" type="number" min="0" placeholder="ex. 4" value={rooms} onChange={(e) => setRooms(e.target.value)} />
                  </div>
                  <p className="text-[11px] text-slate-500">Le total compte aussi débarras, petit magasin… (ex. 3 chambres + 1 salon + 1 débarras = 5 pièces). Entrée coucher ou studio : indiquez simplement 1 pièce.</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input label="Salles d'eau" type="number" min="0" value={bathrooms} onChange={(e) => setBathrooms(e.target.value)} />
                  <Input label="Surface (m²)" type="number" min="0" value={surface} onChange={(e) => setSurface(e.target.value)} />
                </div>
                {hasStructureDetails && (
                  <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">Structure</h3>
                      <p className="mt-1 text-[11px] text-slate-500">Ces précisions sont requises pour les appartements, maisons personnelles et immeubles.</p>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <label htmlFor="pf-household-count" className={labelClass}>Nombre de ménages</label>
                        <select id="pf-household-count" value={householdCount} onChange={(e) => setHouseholdCount(e.target.value)} className={selectClass}>
                          <option value="">Sélectionner…</option>
                          {Array.from({ length: 29 }, (_, i) => i + 2).map((count) => <option key={count} value={count}>{count}</option>)}
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="pf-floor-number" className={labelClass}>Niveau</label>
                        <select id="pf-floor-number" value={floorNumber} onChange={(e) => setFloorNumber(e.target.value)} className={selectClass}>
                          <option value="">Sélectionner…</option>
                          <option value="0">Rez-de-chaussée</option>
                          {Array.from({ length: 30 }, (_, i) => i + 1).map((floor) => <option key={floor} value={floor}>{floor === 1 ? '1er étage' : `${floor}e étage`}</option>)}
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="pf-households-per-floor" className={labelClass}>Ménages par niveau</label>
                        <select id="pf-households-per-floor" value={householdsPerFloor} onChange={(e) => setHouseholdsPerFloor(e.target.value)} className={selectClass}>
                          <option value="">Sélectionner…</option>
                          {Array.from({ length: 30 }, (_, i) => i + 1).map((count) => <option key={count} value={count}>{count}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>
                )}
                <div className="space-y-1.5">
                  <span className={labelClass}>Équipements existants</span>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {AMENITIES.map((a) => {
                      const on = amenities.includes(a);
                      return (
                        <label key={a} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-xs transition-colors ${on ? 'border-brand-600 bg-brand-50 font-medium text-brand-800' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
                          <input type="checkbox" checked={on} onChange={() => toggleAmenity(a)} className="rounded text-brand-600" />
                          {a}
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">Équipements et compteurs</h3>
                    <p className="mt-1 text-[11px] text-slate-500">Sélectionnez une réponse ou « Non concerné » pour chaque équipement absent du bien.</p>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label htmlFor="pf-water-meter" className={labelClass}>Eau</label>
                      <select id="pf-water-meter" value={waterMeterType} onChange={(e) => setWaterMeterType(e.target.value as MeterAvailability | '')} className={selectClass}>
                        <option value="">Sélectionner…</option>
                        {METER_AVAILABILITY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="pf-electricity-meter" className={labelClass}>Électricité</label>
                      <select id="pf-electricity-meter" value={electricityMeterType} onChange={(e) => setElectricityMeterType(e.target.value as MeterAvailability | '')} className={selectClass}>
                        <option value="">Sélectionner…</option>
                        {METER_AVAILABILITY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="pf-air-conditioning" className={labelClass}>Climatisation</label>
                      <select id="pf-air-conditioning" value={airConditioningStatus} onChange={(e) => setAirConditioningStatus(e.target.value as EquipmentAvailability | '')} className={selectClass}>
                        <option value="">Sélectionner…</option>
                        {EQUIPMENT_AVAILABILITY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="pf-fan-status" className={labelClass}>Brasseurs</label>
                      <select id="pf-fan-status" value={fanStatus} onChange={(e) => setFanStatus(e.target.value as EquipmentAvailability | '')} className={selectClass}>
                        <option value="">Sélectionner…</option>
                        {EQUIPMENT_AVAILABILITY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="pf-garage-capacity" className={labelClass}>Garage personnel</label>
                      <select id="pf-garage-capacity" value={garageCapacity} onChange={(e) => setGarageCapacity(e.target.value)} className={selectClass}>
                        <option value="">Sélectionner…</option>
                        <option value="0">Aucun garage</option>
                        {Array.from({ length: 30 }, (_, i) => i + 1).map((count) => <option key={count} value={count}>{count} véhicule{count > 1 ? 's' : ''}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-700">
                    <label className="inline-flex items-center gap-2">
                      <input type="checkbox" checked={vehicleAccess === true} onChange={(e) => setVehicleAccess(e.target.checked)} className="rounded text-brand-600" />
                      Accès véhicules
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input type="checkbox" checked={secureMotorcycleAccess === true} onChange={(e) => setSecureMotorcycleAccess(e.target.checked)} className="rounded text-brand-600" />
                      Accès motos sécurisé
                    </label>
                  </div>
                  {(vehicleAccess === null || secureMotorcycleAccess === null) && (
                    <p className="text-[11px] text-slate-500">Certaines informations d’accès de cette ancienne annonce ne sont pas encore renseignées.</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pf-accessibility" className={labelClass}>Accessibilité</label>
                  <select id="pf-accessibility" value={accessibility} onChange={(e) => setAccessibility(e.target.value as PropertyAccessibility | '')} className={selectClass}>
                    <option value="">Sélectionner…</option>
                    {PROPERTY_ACCESSIBILITY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    {accessibility === 'roadside' && <option value="roadside">Ancienne valeur : bord des pavés, goudron ou grande voie</option>}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pf-desc" className={labelClass}>Description</label>
                  <textarea id="pf-desc" rows={4} placeholder="Luminosité, état général, proximité des axes principaux, écoles…" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-slate-300 p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20" />
                </div>
                <div className="space-y-1.5">
                  <span className={labelClass}>Conditions locatives <span className="font-normal normal-case text-slate-500">(affichées dans l'annonce)</span></span>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Input label="Caution (mois)" type="number" min="0" step="0.5" placeholder="ex. 3" value={depositMonths} onChange={(e) => setDepositMonths(e.target.value)} />
                    <Input label="Avance (mois)" type="number" min="0" step="0.5" placeholder="ex. 3" value={advanceMonths} onChange={(e) => setAdvanceMonths(e.target.value)} />
                    <Input label="Commission (mois)" type="number" min="0" step="0.5" placeholder="ex. 1" value={commissionMonths} onChange={(e) => setCommissionMonths(e.target.value)} />
                    <MoneyInput label="Caution eau & électricité" placeholder="montant FCFA" value={utilitiesDeposit} onValueChange={setUtilitiesDeposit} />
                  </div>
                  <div className="max-w-sm space-y-1.5">
                    <label htmlFor="pf-visit-fee" className={labelClass}>Frais de visite (FCFA)</label>
                    <select id="pf-visit-fee" value={visitFeeAmount} onChange={(e) => setVisitFeeAmount(e.target.value)} className={selectClass}>
                      <option value="">Sélectionner…</option>
                      <option value="0">Aucun frais</option>
                      {[2000, 3000, 5000, 10000].map((amount) => <option key={amount} value={amount}>{amount.toLocaleString('fr-FR')} FCFA</option>)}
                    </select>
                  </div>
                  <p className="text-[11px] text-slate-500">Le montant est indicatif : aucun paiement ne doit être effectué avant la visite et la vérification du bien.</p>
                </div>
                <Input label="Autres conditions (facultatif)" placeholder="ex. Paiement par trimestre possible" value={conditions} onChange={(e) => setConditions(e.target.value)} />
              </>
            )}

            {step === 2 && (
              <>
                <label
                  htmlFor="pf-photos"
                  onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={handleDrop}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 text-center transition-colors focus-within:ring-2 focus-within:ring-brand-600 ${dragging ? 'border-brand-600 bg-brand-50' : 'border-slate-300 hover:border-brand-400 hover:bg-slate-50'} ${uploading ? 'pointer-events-none opacity-70' : ''}`}
                >
                  <UploadCloud className="mb-2 h-9 w-9 text-brand-500" />
                  <span className="text-sm font-semibold text-brand-700">{uploading ? 'Chargement en cours…' : 'Touchez ici pour ajouter vos photos'}</span>
                  <span className="mt-1 text-[11px] text-slate-500">Sélectionnez toutes les photos voulues d'un seul coup dans votre galerie, ou glissez-les ici.</span>
                  <span className="mt-0.5 text-[11px] text-slate-500">Choisissez d'abord la photo qui résume le mieux le bien : la première sélectionnée devient la couverture, la 2e vient ensuite, etc.</span>
                  <input id="pf-photos" type="file" multiple accept="image/*" onChange={handlePhotos} disabled={uploading} className="sr-only" />
                </label>
                {photos.length > 0 && (
                  <p className="text-[11px] text-slate-500">{photos.length} photo(s). La première (« Couverture ») s'affiche en tête de l'annonce et dans les partages.</p>
                )}
                {photos.length > 0 && (
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                    {photos.map((url, idx) => (
                      <div key={url.slice(-24) + idx} className="relative aspect-16/10 overflow-hidden rounded-lg border border-slate-200">
                        <img src={url} alt={`Photo ${idx + 1} du bien`} className="h-full w-full object-cover" />
                        {idx === 0 ? (
                          <span className="absolute left-1 top-1 rounded bg-brand-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">Couverture</span>
                        ) : (
                          <button type="button" onClick={() => makeCover(idx)} aria-label={`Mettre la photo ${idx + 1} en couverture`} className="absolute bottom-1 left-1 inline-flex items-center gap-1 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-black/80">
                            <Star className="h-3 w-3" /> Couverture
                          </button>
                        )}
                        <button type="button" onClick={() => setPhotos(photos.filter((_, i) => i !== idx))} aria-label={`Supprimer la photo ${idx + 1}`} className="absolute right-1 top-1 rounded-full bg-rose-600 p-1 text-white">
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 p-5 text-center">
                  <Video className="mb-2 h-6 w-6 text-slate-400" />
                  <label className="cursor-pointer text-xs font-semibold text-brand-700 hover:underline">
                    <span>Ajouter une vidéo (facultatif)</span>
                    <input type="file" accept="video/*" onChange={handleVideos} disabled={uploading} className="sr-only" />
                  </label>
                  <p className="mt-1 text-[11px] text-slate-500">MP4 ou WebM, 50 Mo maximum.</p>
                </div>
                {videos.length > 0 && (
                  <ul className="space-y-2">
                    {videos.map((url, idx) => (
                      <li key={url} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-2 text-xs">
                        <video src={url} className="h-14 w-24 rounded bg-slate-100 object-cover" muted preload="metadata" />
                        <span className="flex-1 truncate text-slate-600">Vidéo {idx + 1}</span>
                        <button type="button" onClick={() => setVideos(videos.filter((_, i) => i !== idx))} className="text-rose-600 hover:underline">Retirer</button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}

            {step === 3 && (
              <>
                <h2 className="text-sm font-semibold text-slate-900">Vérifiez puis publiez</h2>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  <dt className="text-slate-500">Bien</dt><dd className="font-medium text-slate-900">{title || '-'} ({types.join(', ')})</dd>
                  <dt className="text-slate-500">Lieu</dt><dd className="font-medium text-slate-900">{[neighborhood, city].filter(Boolean).join(', ')}</dd>
                  <dt className="text-slate-500">Loyer</dt><dd className="font-medium text-slate-900">{priceNum ? formatPrice(priceNum) : '-'}{chargesNum ? ` + ${formatPrice(chargesNum)} de charges` : ''}</dd>
                  <dt className="text-slate-500">Médias</dt><dd className="font-medium text-slate-900">{photos.length} photo(s), {videos.length} vidéo(s)</dd>
                </dl>
                {canPublish && <div className={`flex items-start gap-3 rounded-lg border p-3 ${isPublished ? 'border-brand-200 bg-brand-50' : 'border-slate-200 bg-slate-50'}`}>
                  {isPublished ? <Globe className="mt-0.5 h-4 w-4 text-brand-600" /> : <EyeOff className="mt-0.5 h-4 w-4 text-slate-500" />}
                  <div>
                    <p className="text-xs font-semibold text-slate-900">{isPublished ? 'Cette annonce est en ligne' : isEditing ? 'Cette annonce est un brouillon' : "Cette annonce n'est pas encore en ligne"}</p>
                    <p className="text-[11px] text-slate-600">
                      {isPublished
                        ? 'Elle est visible sur le site public. Vous pouvez la retirer à tout moment.'
                        : isEditing
                          ? "Elle n'est visible que de vous. Publiez-la quand vous voulez."
                          : "Cliquez sur « Publier maintenant » pour la mettre en ligne, ou sur « Enregistrer en brouillon » pour la publier plus tard. Rien n'est publié tant que vous n'avez pas cliqué."}
                    </p>
                  </div>
                </div>}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="button" variant="ghost" onClick={() => (step === 0 ? navigate(backPath) : setStep(step - 1))}>
              {step === 0 ? 'Annuler' : 'Précédent'}
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              {!isEditing && canPublish && (
                <Button type="button" variant="outline" isLoading={loading} onClick={() => save(false)}>
                  Enregistrer en brouillon
                </Button>
              )}
              {step < STEPS.length - 1 ? (
                <Button type="submit" variant="primary">
                  Suivant <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              ) : isEditing ? (
                <>
                  <Button type="button" variant="outline" isLoading={loading} onClick={() => save(isPublished)}>
                    Enregistrer
                  </Button>
                  {canPublish && (
                    <Button type="button" variant="primary" isLoading={loading} onClick={() => save(!isPublished)}>
                      {isPublished ? 'Retirer du site (brouillon)' : 'Publier maintenant'}
                    </Button>
                  )}
                </>
              ) : (
                <Button type="button" variant="primary" isLoading={loading} onClick={() => save(canPublish)}>
                  {canPublish ? 'Publier maintenant' : 'Enregistrer'}
                </Button>
              )}
            </div>
          </div>
        </form>

        {/* Aperçu en direct */}
        <aside aria-label="Aperçu de l'annonce" className="lg:sticky lg:top-6 lg:self-start">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Aperçu</p>
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
            <div className="aspect-16/10 bg-slate-100">
              {photos[0] ? (
                <img src={photos[0]} alt="Photo principale" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full flex-col items-center justify-center text-slate-400">
                  <Building className="mb-1 h-9 w-9 stroke-1" />
                  <span className="text-xs">Photos à venir</span>
                </div>
              )}
            </div>
            <div className="space-y-2 p-4">
              <div className="flex flex-wrap gap-1">{types.map((t) => <span key={t} className="inline-block rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">{t}</span>)}</div>
              <h3 className="text-sm font-semibold text-ink">{title || "Titre de l'annonce"}</h3>
              <p className="flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3 w-3" />{[neighborhood, city].filter(Boolean).join(', ') || 'Lieu'}</p>
              <p className="text-base font-bold text-brand-700">
                {priceNum ? formatPrice(priceNum) : 'Loyer'} <span className="text-xs font-normal text-slate-500">/ mois</span>
              </p>
              {chargesNum > 0 && <p className="text-[11px] text-slate-500">+ {formatPrice(chargesNum)} de charges</p>}
              <p className="text-[11px] text-slate-500">
                {[rooms && `${rooms} pièces`, bedrooms && `${bedrooms} ch.`, surface && `${surface} m²`].filter(Boolean).join(' · ')}
              </p>
              {amenities.length > 0 && (
                <p className="text-[11px] text-slate-500">{amenities.slice(0, 4).join(' · ')}{amenities.length > 4 ? ` +${amenities.length - 4}` : ''}</p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
