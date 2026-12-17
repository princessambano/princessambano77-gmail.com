import type { LanguageCode } from '../types';

export interface TranslationSet {
  appName: string;
  barangayLabel: string;
  reportEmergency: string;
  reportIncident: string;
  navHome: string;
  navReports: string;
  navMap: string;
  navGuides: string;
  navAlerts: string;
  navAnalytics: string;
  navManage: string;
  hotlinesTitle: string;
  evacuationTitle: string;
  tapToCall: string;
  privacyNoticeTitle: string;
  languageName: string;
}

export const TRANSLATIONS: Record<LanguageCode, TranslationSet> = {
  en: {
    appName: 'Anahawon SafeCommunity',
    barangayLabel: 'Barangay Anahawon, Maramag, Bukidnon',
    reportEmergency: 'Report Emergency',
    reportIncident: 'Report Incident',
    navHome: 'Home',
    navReports: 'Reports',
    navMap: 'Safety Map',
    navGuides: 'Guides',
    navAlerts: 'Alerts',
    navAnalytics: 'Analytics',
    navManage: 'Manage',
    hotlinesTitle: 'Emergency Hotlines',
    evacuationTitle: 'Evacuation Centers',
    tapToCall: 'Tap to Call',
    privacyNoticeTitle: 'Data Privacy Notice (RA 10173)',
    languageName: 'English',
  },
  fil: {
    appName: 'Anahawon SafeCommunity',
    barangayLabel: 'Barangay Anahawon, Maramag, Bukidnon',
    reportEmergency: 'Mag-ulat ng Emerhensya',
    reportIncident: 'Mag-ulat ng Insidente',
    navHome: 'Tahanan',
    navReports: 'Mga Ulat',
    navMap: 'Mapa',
    navGuides: 'Gabay',
    navAlerts: 'Alerto',
    navAnalytics: 'Datos',
    navManage: 'Pamahalaan',
    hotlinesTitle: 'Mga Emergency Hotline',
    evacuationTitle: 'Mga Evacuation Center',
    tapToCall: 'Pindutin para Tumawag',
    privacyNoticeTitle: 'Paunawa sa Privacy ng Datos (RA 10173)',
    languageName: 'Filipino',
  },
  ceb: {
    appName: 'Anahawon SafeCommunity',
    barangayLabel: 'Barangay Anahawon, Maramag, Bukidnon',
    reportEmergency: 'I-report ang Emerhensya',
    reportIncident: 'I-report ang Insidente',
    navHome: 'Balay',
    navReports: 'Mga Report',
    navMap: 'Mapa',
    navGuides: 'Giya',
    navAlerts: 'Alerto',
    navAnalytics: 'Analitika',
    navManage: 'Dumala',
    hotlinesTitle: 'Mga Emergency Hotline',
    evacuationTitle: 'Mga Evacuation Center',
    tapToCall: 'Pindota Aron Motawag',
    privacyNoticeTitle: 'Pahibalo sa Data Privacy (RA 10173)',
    languageName: 'Cebuano',
  },
};
