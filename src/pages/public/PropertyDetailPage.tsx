import { PhotoSlider } from '../../components/public/PhotoSlider';
import { APPLICATIONS_ENABLED } from '../../lib/features';
import { Seo } from '../../components/seo/Seo';
import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { propertyService } from '../../services/properties/propertyService';
import type { Property } from '../../types';
import { useGeo } from '../../contexts/GeoContext';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { getSupabase } from '../../services/supabase/client';
import { VisitRequestModal } from '../../components/public/VisitRequestModal';
import { ApplicationModal } from '../../components/public/ApplicationModal';
import { InquiryModal } from '../../components/public/InquiryModal';
import { ShareProperty } from '../../components/public/ShareProperty';
import { PropertyUnavailable } from '../../components/public/PropertyUnavailable';
import { useAuth } from '../../contexts/AuthContext';
import {
  typesOf,
  conditionLabel,
  roomsSummary,
  entryConditions,
  METER_AVAILABILITY_OPTIONS,
  EQUIPMENT_AVAILABILITY_OPTIONS,
  PROPERTY_ACCESSIBILITY_OPTIONS,
  LEGACY_ACCESSIBILITY_LABELS,
} from '../../lib/catalog';
import {
  MapPin,
  Bed,
  Bath,
  Maximize2,
  Calendar,
  MessageSquare,
  ArrowLeft,
  Building,
  Check,
  ShieldCheck,
  Droplets,
  Wifi,
  Info,
} from 'lucide-react';

export function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { formatPrice } = useGeo();
  const { user, isSuperAdmin } = useAuth();

  const [property, setProperty] = useState<Property | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);

  // Modals
  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [applicationOpen, setApplicationOpen] = useState(false);
  const [inquiryModalOpen, setInquiryModalOpen] = useState(false);

  useEffect(() => {
    async function load() {
      if (!id) return;
      setLoading(true);
      try {
        const found = await propertyService.getPropertyById(id);
        // L'annonceur (agence/agent) n'est pas lisible directement par le public : fonction dédiée.
        if (found && !(found as any).owner?.phone && !(found as any).profiles?.phone) {
          try {
            const sb = getSupabase();
            const { data } = sb ? await sb.rpc('get_property_advertiser', { p_property_id: found.id }) : { data: null };
            const adv = Array.isArray(data) ? data[0] : data;
            if (adv) (found as any).owner = adv;
          } catch { /* sans la migration 0022, on garde le comportement actuel */ }
        }
        setProperty(found);
      } catch (err) {
        console.error('Error fetching property details:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="h-96 rounded-lg bg-slate-200 animate-pulse mb-6" />
        <div className="h-8 w-1/2 rounded bg-slate-200 animate-pulse mb-4" />
        <div className="h-4 w-1/4 rounded bg-slate-200 animate-pulse" />
      </div>
    );
  }

  // Retirée, non publiée (brouillon), louée ou inexistante : le public voit « bien indisponible ».
  // Le propriétaire et l'équipe Daheemo gardent l'accès pour prévisualiser leur annonce.
  const canPreview = Boolean(property && (isSuperAdmin || (user && user.id === property.user_id)));
  const hiddenFromPublic = !property || !property.published || property.status === 'rented';
  if (!property || (hiddenFromPublic && !canPreview)) {
    return <PropertyUnavailable city={property?.city} excludeId={property?.id} />;
  }

  const photos = property.photos || [];
  const currentPhoto = photos.length > 0 ? photos[selectedPhotoIndex] : null;

  const isVerified = property.owner_verified
    || property.owner?.is_verified
    || property.owner?.verification_status === 'verified'
    || property.profiles?.is_verified
    || property.profiles?.verification_status === 'verified';
  const advertiser = property.owner || property.profiles;
  const advertiserName = advertiser?.agency_name?.trim() || advertiser?.full_name?.trim() || 'Annonceur';
  const advertiserPhone = advertiser?.phone?.trim() || '';
  const advertiserWhatsAppDigits = advertiserPhone.replace(/\D/g, '');
  const advertiserWhatsAppLink = advertiserWhatsAppDigits.length >= 6
    ? `https://wa.me/${advertiserWhatsAppDigits}?text=${encodeURIComponent(`Bonjour, je vous contacte au sujet du bien « ${property.title} » à ${property.city}.\n\nLien du bien : ${typeof window !== 'undefined' ? window.location.origin : 'https://loyerpro.vercel.app'}/properties/${property.slug || property.id}`)}`
    : null;

  return (
    <>
      <Seo title={`${property.title} – ${property.city}`} noindex={hiddenFromPublic} description={`${property.title} à ${property.city}. ${(property.description || '').slice(0, 140)}`} path={`/properties/${property.slug || property.id}`} image={property.photos?.[0]?.startsWith("http") ? property.photos[0] : undefined} />
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {hiddenFromPublic && (
        <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          Aperçu réservé : {!property.published ? "cette annonce est un brouillon" : 'ce bien est marqué loué'}, les visiteurs voient « Ce bien n'est plus disponible ».
        </div>
      )}
      {/* Back button */}
      <div>
        <Link
          to="/properties"
          className="inline-flex items-center text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Retour aux chambres & logements
        </Link>
      </div>

      {/* Main Grid: Gallery & Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Photos & Details */}
        <div className="lg:col-span-2 space-y-6">
          {/* Main Photo Gallery */}
          <div className="space-y-2">
            <div className="relative aspect-16/10 rounded-lg overflow-hidden bg-slate-100 border border-slate-200">
              {currentPhoto ? (
                <PhotoSlider photos={photos} alt={`${property.title} – photo ${selectedPhotoIndex + 1}`} index={selectedPhotoIndex} onIndexChange={setSelectedPhotoIndex} max={20} interval={5000} />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center text-slate-400">
                  <Building className="h-16 w-16 mb-2 stroke-1" />
                  <span className="text-xs">Aucune photo pour ce logement</span>
                </div>
              )}

              <div className="absolute top-3 left-3 right-3 flex flex-wrap items-start gap-1.5 sm:top-4 sm:left-4 sm:right-4 sm:gap-2">
                {typesOf(property).map((t) => (
                  <React.Fragment key={t}>
                    <Badge variant="default" className="bg-white/95 text-slate-900 shadow-sm font-bold text-xs">
                      {t}
                    </Badge>
                  </React.Fragment>
                ))}
                {property.property_condition && (
                  <Badge variant="default" className="bg-brand-600 text-white shadow-sm font-bold text-xs">
                    {conditionLabel(property.property_condition)}
                  </Badge>
                )}
                {isVerified && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-brand-600 text-white shadow-xs">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Bailleur Certifié CNI</span>
                  </span>
                )}
                <Badge
    variant={property.status === 'available' ? 'success' : 'warning'}
    className="shadow-sm font-bold text-xs"
  >
    {property.status === 'available' ? 'Disponible' : property.status === 'rented' ? 'Loué' : 'En travaux'}
  </Badge>
              </div>


              {property.charges_included && (
                <div className="absolute bottom-8 left-3 sm:left-4">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-slate-900/90 text-white">
                    Charges comprises dans le loyer
                  </span>
                </div>
              )}
            </div>

            {/* Thumbnails */}
            {photos.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {photos.map((url, idx) => (
                  <button
                    key={idx}
                    onClick={() => setSelectedPhotoIndex(idx)}
                    className={`relative h-18 w-24 shrink-0 rounded-md overflow-hidden border-2 transition-all ${
                      selectedPhotoIndex === idx ? 'border-slate-900 ring-2 ring-slate-900/20' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={url} alt={`${property.title} – photo ${idx + 1}`} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Title & Key characteristics */}
          <div className="space-y-3 pb-6 border-b border-slate-200">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
              <MapPin className="h-3.5 w-3.5 text-slate-400" />
              <span>
                {property.address ? `${property.address}, ` : ''}
                {property.neighborhood ? `${property.neighborhood}, ` : ''}
                {property.city}
                {property.country ? ` · ${property.country}` : ''}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              {property.title}
            </h1>

            {/* Key specs pills */}
            <div className="flex flex-wrap items-center gap-3 pt-2 text-xs text-slate-700">
              {roomsSummary(property).map((r) => (
                <div key={r} className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-100 font-semibold">
                  <Bed className="h-4 w-4 text-slate-500" />
                  <span>{r.charAt(0).toUpperCase() + r.slice(1)}</span>
                </div>
              ))}
              {property.bathroom_type ? (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-100 font-semibold">
                  <Bath className="h-4 w-4 text-slate-500" />
                  <span>{property.bathroom_type === 'private' ? 'Salle d’eau privée' : 'Salle d’eau partagée'}</span>
                </div>
              ) : property.bathrooms > 0 ? (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-100 font-semibold">
                  <Bath className="h-4 w-4 text-slate-500" />
                  <span>{property.bathrooms} Salle{property.bathrooms > 1 ? 's' : ''} d'eau</span>
                </div>
              ) : null}
              {property.surface && property.surface > 0 && (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-100 font-semibold">
                  <Maximize2 className="h-4 w-4 text-slate-500" />
                  <span>{property.surface} m²</span>
                </div>
              )}
              {property.special_usage && (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-100 font-semibold">
                  <span>Usage : {property.special_usage}</span>
                </div>
              )}
            </div>
          </div>

          {/* Description */}
          <div className="space-y-2 pb-6 border-b border-slate-200">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Description détaillée
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 whitespace-pre-line leading-relaxed">
              {property.description || 'Aucune description détaillée communiquée pour ce logement.'}
            </p>
          </div>

          {/* Spécifications Chambre & Commodités Logement */}
          <div className="space-y-3 pb-6 border-b border-slate-200">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Détails & Commodités du logement
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {property.kitchen_type && (
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">Cuisine :</span>
                  <span className="font-semibold text-slate-800">
                    {property.kitchen_type === 'private' ? 'Cuisine privée / kitchenette' : property.kitchen_type === 'shared' ? 'Cuisine partagée' : 'Pas de cuisine'}
                  </span>
                </div>
              )}
              {property.water_meter_type && (
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500 flex items-center gap-1">
                    <Droplets className="h-3.5 w-3.5 text-blue-500" />
                    Alimentation Eau :
                  </span>
                  <span className="font-semibold text-slate-800">
                    {METER_AVAILABILITY_OPTIONS.find((option) => option.value === property.water_meter_type)?.label || property.water_meter_type}
                  </span>
                </div>
              )}
              {property.electricity_meter_type && (
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500 flex items-center gap-1">
                    Compteur électricité :
                  </span>
                  <span className="font-semibold text-slate-800">
                    {METER_AVAILABILITY_OPTIONS.find((option) => option.value === property.electricity_meter_type)?.label || property.electricity_meter_type}
                  </span>
                </div>
              )}
              {property.air_conditioning_status && (
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">Climatisation :</span>
                  <span className="font-semibold text-slate-800">
                    {EQUIPMENT_AVAILABILITY_OPTIONS.find((option) => option.value === property.air_conditioning_status)?.label || property.air_conditioning_status}
                  </span>
                </div>
              )}
              {property.fan_status && (
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">Brasseurs :</span>
                  <span className="font-semibold text-slate-800">
                    {EQUIPMENT_AVAILABILITY_OPTIONS.find((option) => option.value === property.fan_status)?.label || property.fan_status}
                  </span>
                </div>
              )}
              {property.garage_capacity != null && (
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">Garage personnel :</span>
                  <span className="font-semibold text-slate-800">
                    {property.garage_capacity === 0 ? 'Aucun' : `${property.garage_capacity} véhicule${property.garage_capacity > 1 ? 's' : ''}`}
                  </span>
                </div>
              )}
              {property.vehicle_access != null && (
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">Accès véhicules :</span>
                  <span className="font-semibold text-slate-800">{property.vehicle_access ? 'Oui' : 'Non'}</span>
                </div>
              )}
              {property.secure_motorcycle_access != null && (
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">Accès motos sécurisé :</span>
                  <span className="font-semibold text-slate-800">{property.secure_motorcycle_access ? 'Oui' : 'Non'}</span>
                </div>
              )}
              {property.accessibility && (
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">Accessibilité :</span>
                  <span className="font-semibold text-slate-800">
                    {PROPERTY_ACCESSIBILITY_OPTIONS.find((option) => option.value === property.accessibility)?.label || (property.accessibility ? LEGACY_ACCESSIBILITY_LABELS[property.accessibility] : '') || property.accessibility}
                  </span>
                </div>
              )}
              {property.household_count != null && (
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">Nombre de ménages :</span>
                  <span className="font-semibold text-slate-800">{property.household_count}</span>
                </div>
              )}
              {property.floor_number != null && (
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">Niveau :</span>
                  <span className="font-semibold text-slate-800">
                    {property.floor_number === 0 ? 'Rez-de-chaussée' : property.floor_number === 1 ? '1er étage' : `${property.floor_number}e étage`}
                  </span>
                </div>
              )}
              {property.households_per_floor != null && (
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">Ménages par niveau :</span>
                  <span className="font-semibold text-slate-800">{property.households_per_floor}</span>
                </div>
              )}
              {property.wifi_speed && (
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500 flex items-center gap-1">
                    <Wifi className="h-3.5 w-3.5 text-indigo-500" />
                    Connexion Internet :
                  </span>
                  <span className="font-semibold text-slate-800">{property.wifi_speed}</span>
                </div>
              )}
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 pt-2 text-xs sm:grid-cols-3">
              {property.charges_amount ? <div><dt className="text-slate-500">Charges</dt><dd className="font-semibold text-slate-800">{formatPrice(property.charges_amount)} / mois</dd></div> : null}
              {property.lease_duration_months ? <div><dt className="text-slate-500">Durée de bail</dt><dd className="font-semibold text-slate-800">{property.lease_duration_months} mois</dd></div> : null}
              {property.available_from ? <div><dt className="text-slate-500">Disponible dès le</dt><dd className="font-semibold text-slate-800">{new Date(property.available_from).toLocaleDateString('fr-FR')}</dd></div> : null}
              {property.rental_type === 'seasonal' ? <div><dt className="text-slate-500">Location</dt><dd className="font-semibold text-slate-800">Saisonnière</dd></div> : null}
            </dl>

            {property.videos && property.videos.length > 0 && (
              <div className="space-y-2 pt-2">
                {property.videos.map((src, i) => (
                  <video key={src} src={src} controls preload="metadata" className="w-full rounded-lg bg-slate-100" aria-label={`Vidéo ${i + 1} du bien`} />
                ))}
              </div>
            )}

            {property.amenities && property.amenities.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 text-xs">
                {property.amenities.map((item, i) => (
                  <div key={i} className="flex items-center gap-2 text-slate-700">
                    <Check className="h-3.5 w-3.5 text-brand-600 shrink-0" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Conditions de bail (Caution, Avance, etc.) */}
          {(property.conditions || entryConditions(property).length > 0 || property.visit_fee_amount != null) && (
            <div className="space-y-2 pb-6 border-b border-slate-200">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Conditions locatives
              </h2>
              <div className="space-y-3 text-xs text-slate-600 bg-slate-50 p-4 rounded-md border border-slate-200 leading-relaxed">
                {entryConditions(property, (n) => formatPrice(n, property.currency)).length > 0 && (
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                    {entryConditions(property, (n) => formatPrice(n, property.currency)).map((c) => (
                      <div key={c.label}><dt className="text-slate-500">{c.label}</dt><dd className="font-semibold text-slate-900">{c.value}</dd></div>
                    ))}
                    {property.visit_fee_amount != null && (
                      <div>
                        <dt className="text-slate-500">Frais de visite</dt>
                        <dd className="font-semibold text-slate-900">
                          {property.visit_fee_amount === 0 ? 'Aucun frais annoncé' : `${property.visit_fee_amount.toLocaleString('fr-FR')} FCFA`}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}
                {property.visit_fee_amount != null && entryConditions(property).length === 0 && (
                  <p className="font-semibold text-slate-900">
                    Frais de visite : {property.visit_fee_amount === 0 ? 'Aucun frais annoncé' : `${property.visit_fee_amount.toLocaleString('fr-FR')} FCFA`}
                  </p>
                )}
                {property.conditions && <p>{property.conditions}</p>}
                {property.visit_fee_amount != null && property.visit_fee_amount > 0 && (
                  <p className="text-[11px] text-slate-500">Montant indicatif annoncé par l’annonceur. N’effectuez aucun paiement avant la visite et la vérification du bien.</p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Price Card & Contact CTAs */}
        <div className="space-y-4">
          <div className="sticky top-24 rounded-lg border border-slate-200 bg-white p-6 shadow-sm space-y-6">
            <div>
              <span className="text-xs text-slate-500 block font-semibold uppercase tracking-wider">
                Loyer mensuel
              </span>
              <div className="text-3xl font-extrabold text-slate-900 mt-1">
                {formatPrice(property.price, property.currency)}
              </div>
              <span className="text-[11px] text-slate-500 block mt-1">
                {property.charges_included ? '✓ Charges comprises' : 'Charges eau/électricité au compteur'}
              </span>
            </div>

            {/* Actions Buttons */}
            <div className="space-y-2.5">
              <Button
                onClick={() => setVisitModalOpen(true)}
                variant="primary"
                size="lg"
                className="w-full justify-center bg-brand-600 text-white font-bold"
              >
                <Calendar className="mr-2 h-4 w-4" />
                Demander une visite
              </Button>

              {APPLICATIONS_ENABLED && (<>
              <Button
                onClick={() => setApplicationOpen(true)}
                variant="outline"
                size="lg"
                className="w-full justify-center text-xs font-semibold"
              >
                Déposer ma candidature
              </Button>

              <Button
                onClick={() => setInquiryModalOpen(true)}
                variant="outline"
                size="lg"
                className="w-full justify-center text-xs font-semibold"
              >
                <MessageSquare className="mr-2 h-4 w-4" />
                Poser une question au bailleur
              </Button>
              </>)}

              <ShareProperty
                title={property.title}
                description={property.description}
                summary={`${property.city} · ${formatPrice(property.price, property.currency)}/mois`}
                path={`/properties/${property.slug || property.id}`}
              />
            </div>

            {/* Annonceur et coordonnées */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-brand-600 shrink-0" />
                  <span>{advertiserName}</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {isVerified
                    ? 'Identité et documents de propriété validés par l’équipe conformité Daheemo.'
                    : 'Annonceur de ce bien. Contactez-le pour toute question ou pour organiser une visite.'}
                </p>
                {advertiserPhone ? (
                  advertiserWhatsAppLink ? (
                    <a href={advertiserWhatsAppLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800">
                      <MessageSquare className="h-3.5 w-3.5" />
                      WhatsApp : {advertiserPhone}
                    </a>
                  ) : (
                    <p className="text-xs font-semibold text-slate-700">Téléphone : {advertiserPhone}</p>
                  )
                ) : (
                  <p className="text-[11px] text-slate-500">Numéro WhatsApp non renseigné.</p>
                )}
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                <Info className="h-3.5 w-3.5 shrink-0" />
                <span>N’effectuez aucun paiement avant la visite et la vérification du bien.</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      <VisitRequestModal
        isOpen={visitModalOpen}
        onClose={() => setVisitModalOpen(false)}
        property={property}
      />

      <ApplicationModal isOpen={applicationOpen} onClose={() => setApplicationOpen(false)} property={property} />

      <InquiryModal
        isOpen={inquiryModalOpen}
        onClose={() => setInquiryModalOpen(false)}
        property={property}
      />
    </div>
    </>
  );
}
