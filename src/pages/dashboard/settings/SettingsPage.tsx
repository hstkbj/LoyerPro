import { BackupPanel } from '../../../components/dossier/BackupPanel';
import { compressImageToDataUrl } from '../../../lib/imageCompress';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../contexts/AuthContext';
import { useGeo } from '../../../contexts/GeoContext';
import type { VerificationDocument } from '../../../types';
import { documentTypeService, typesFor, DEFAULT_DOCUMENT_TYPES, type DocumentType } from '../../../services/verification/documentTypeService';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import {
  Settings,
  CreditCard,
  User,
  ShieldCheck,
  ShieldAlert,
  Smartphone,
  ExternalLink,
  Upload,
  CheckCircle2,
  Clock,
  FileText,
  FileCheck,
  X,
  AlertCircle,
} from 'lucide-react';

export function SettingsPage() {
  const { profile, updateProfile, submitVerificationDocuments } = useAuth();
  const { currentCountry, currentCurrency, availableCountries, formatPrice } = useGeo();
  const [searchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as 'profile' | 'verification') || 'profile';
  const [activeTab, setActiveTab] = useState<'profile' | 'verification'>(initialTab);

  // Profile form state
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [agencyName, setAgencyName] = useState(profile?.agency_name || '');
  const [country, setCountry] = useState(profile?.country || currentCountry.name);
  const [city, setCity] = useState(profile?.city || currentCountry.cities[0] || 'Abidjan');
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  // Verification state
  const [docTypes, setDocTypes] = useState<DocumentType[]>(DEFAULT_DOCUMENT_TYPES);
  const [docTypeId, setDocTypeId] = useState('');
  useEffect(() => {
    documentTypeService.listActive().then(setDocTypes).catch(() => undefined);
  }, []);
  const availableTypes = typesFor(docTypes, 'owner');
  const docType = availableTypes.find((t) => t.id === docTypeId) ?? availableTypes[0];
  const [newDocs, setNewDocs] = useState<VerificationDocument[]>([]);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const verificationStatus = profile?.verification_status || 'unverified';
  const existingDocs = profile?.verification_documents || [];

  const activeCountryObj = availableCountries.find((c) => c.name === country) || currentCountry;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileLoading(true);
    try {
      await updateProfile({
        full_name: fullName.trim(),
        phone: phone.trim(),
        agency_name: agencyName.trim() || undefined,
        country,
        city: city.trim(),
      });
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 3000);
    } catch (err) {
      console.error('Failed to update profile:', err);
    } finally {
      setProfileLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Le fichier ne doit pas dépasser 10 Mo.');
      return;
    }

    setUploadError('');
    compressImageToDataUrl(file, { maxSize: 1800, quality: 0.8 })
      .then((resultStr) => {
        const newDoc: VerificationDocument = {
          id: 'doc_' + Math.random().toString(36).substring(2, 9),
          document_type: docType?.id ?? 'other',
          type_id: docType?.id,
          type_label: docType?.label,
          name: file.name,
          file_url: resultStr,
          uploaded_at: new Date().toISOString(),
          status: 'pending',
        };
      setNewDocs((prev) => [...prev, newDoc]);
      })
      .catch(() => setUploadError('Impossible de lire ce fichier. Essayez une autre image ou un PDF.'));
  };

  const handleRemoveNewDoc = (id: string) => {
    setNewDocs((prev) => prev.filter((d) => d.id !== id));
  };

  const handleSubmitDocs = async () => {
    if (newDocs.length === 0) return;
    setUploadLoading(true);
    setUploadError('');

    try {
      await submitVerificationDocuments(newDocs);
      setNewDocs([]);
      setUploadSuccess(true);
      setTimeout(() => setUploadSuccess(false), 4000);
    } catch (err: any) {
      setUploadError(err.message || "Erreur lors de l'envoi des documents.");
    } finally {
      setUploadLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
          Paramètres & Conformité
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Gérez votre profil bailleur, vos documents d'identité et votre formule d'abonnement.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setActiveTab('profile')}
          className={`pb-3 px-4 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === 'profile'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <User className="h-3.5 w-3.5" />
          <span>Profil & Contact</span>
        </button>

        <button
          onClick={() => setActiveTab('verification')}
          className={`pb-3 px-4 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === 'verification'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Pièces d'Identité & CNI</span>
          {verificationStatus === 'verified' && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-brand-100 text-brand-800 font-bold">
              Certifié
            </span>
          )}
          {verificationStatus === 'pending' && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-100 text-amber-800 font-bold">
              En cours
            </span>
          )}
        </button>
      </div>

      {/* Profile Tab */}
      {activeTab === 'profile' && (
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs max-w-2xl space-y-6">
          {profileSaved && (
            <div className="p-3.5 rounded-md bg-brand-50 border border-brand-200 text-xs text-brand-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-600" />
              <span>Vos informations ont été mises à jour avec succès.</span>
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <Input
              label="Nom & Prénom"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />

            <Input
              label="Nom commercial / agence (facultatif)"
              placeholder="Apparaît sur vos quittances"
              value={agencyName}
              onChange={(e) => setAgencyName(e.target.value)}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 text-left">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Pays d'activité
                </label>
                <select
                  value={country}
                  onChange={(e) => {
                    setCountry(e.target.value);
                    const found = availableCountries.find((c) => c.name === e.target.value);
                    if (found && found.cities[0]) setCity(found.cities[0]);
                  }}
                  className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  {availableCountries.map((c) => (
                    <option key={c.code} value={c.name}>
                      {c.flag} {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 text-left">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Ville principale
                </label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  {activeCountryObj.cities.map((cty) => (
                    <option key={cty} value={cty}>
                      {cty}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <Input
              label="Numéro WhatsApp / Téléphone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <Button type="submit" variant="primary" isLoading={profileLoading} className="font-bold">
                Enregistrer mon profil
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Verification Tab */}
      {activeTab === 'verification' && (
        <div className="space-y-6 max-w-3xl">
          {/* Status Banner */}
          <div className="p-6 rounded-lg bg-white border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-6 w-6 text-brand-600" />
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider">
                    Statut de Conformité du compte
                  </h3>
                  <p className="text-xs text-slate-500">
                    Audit des pièces d'identité garantissant la sécurité des transactions
                  </p>
                </div>
              </div>

              {verificationStatus === 'verified' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-brand-100 text-brand-800">
                  <CheckCircle2 className="h-4 w-4 text-brand-600" />
                  Bailleur Certifié
                </span>
              )}
              {verificationStatus === 'pending' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                  <Clock className="h-4 w-4 text-amber-600" />
                  Audit en cours (24h)
                </span>
              )}
              {verificationStatus === 'unverified' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                  Non vérifié
                </span>
              )}
            </div>

            <div className="text-xs text-slate-600 bg-slate-50 p-4 rounded-md border border-slate-200 leading-relaxed">
              {verificationStatus === 'verified'
                ? 'Félicitations ! Votre profil est validé par notre équipe. Toutes vos annonces de chambres et biens bénéficient de la mention prioritaire "Bailleur Certifié CNI".'
                : verificationStatus === 'pending'
                ? "Vos pièces d'identité sont actuellement en cours d'examen par notre service conformité. Vous recevrez une notification dès validation."
                : "Pour activer le badge de confiance et maximiser les prises de contact de locataires sérieux, veuillez téléverser une copie de votre CNI, passeport ou attestation."}
            </div>
          </div>

          {/* Existing Documents */}
          <div className="p-6 rounded-lg bg-white border border-slate-200 shadow-xs space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Pièces d'identité enregistrées ({existingDocs.length})
            </h4>

            {existingDocs.length === 0 ? (
              <p className="text-xs text-slate-400 italic">
                Aucune pièce n'a encore été soumise pour ce compte.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {existingDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-3.5 rounded-md border border-slate-200 bg-slate-50 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 uppercase">
                        {doc.type_label || doc.document_type}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(doc.uploaded_at).toLocaleDateString('fr-FR')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700 truncate">
                      <FileCheck className="h-4 w-4 text-brand-600 shrink-0" />
                      <span className="truncate">{doc.name}</span>
                    </div>
                    <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full bg-brand-100 text-brand-800">
                      Document reçu
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Upload New Document */}
          <div className="p-6 rounded-lg bg-white border border-slate-200 shadow-xs space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Ajouter une nouvelle pièce d'identité
            </h4>

            {uploadSuccess && (
              <div className="p-3 rounded-md bg-brand-50 border border-brand-200 text-xs text-brand-800 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-brand-600" />
                <span>Documents envoyés avec succès. Notre équipe les traitera sous 24h.</span>
              </div>
            )}

            {uploadError && (
              <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-rose-600" />
                <span>{uploadError}</span>
              </div>
            )}

            <div className="flex flex-wrap gap-2 text-xs" role="group" aria-label="Type de document">
              {availableTypes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={docType?.id === t.id}
                  onClick={() => setDocTypeId(t.id)}
                  className={`px-3 py-1.5 rounded-lg border font-semibold ${
                    docType?.id === t.id ? 'bg-brand-600 text-white border-brand-600' : 'bg-slate-50 text-slate-700'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <label className="border-2 border-dashed border-slate-300 hover:border-slate-400 rounded-md p-6 flex flex-col items-center justify-center gap-2 cursor-pointer bg-slate-50 hover:bg-slate-100/80 transition-colors">
              <Upload className="h-6 w-6 text-slate-400" />
              <div className="text-center">
                <span className="text-xs font-bold text-slate-800">
                  Téléverser : {docType?.label ?? 'document'}
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Format image (JPG, PNG) ou PDF lisible jusqu'à 10 Mo
                </p>
              </div>
              <input
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={handleFileUpload}
              />
            </label>

            {newDocs.length > 0 && (
              <div className="space-y-2 pt-2">
                <span className="text-xs font-bold text-slate-700">Fichiers prêts à être envoyés :</span>
                {newDocs.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between p-2.5 rounded-md bg-blue-50 border border-blue-200 text-xs"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <FileText className="h-4 w-4 text-blue-600 shrink-0" />
                      <span className="font-semibold text-slate-900 truncate">{d.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white text-blue-800 border uppercase">
                        {d.type_label || d.document_type}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveNewDoc(d.id)}
                      className="text-slate-400 hover:text-rose-600 p-1"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                <Button
                  onClick={handleSubmitDocs}
                  isLoading={uploadLoading}
                  variant="primary"
                  size="md"
                  className="w-full bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs"
                >
                  Envoyer ces documents pour validation
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

          <BackupPanel />
    </div>
  );
}
