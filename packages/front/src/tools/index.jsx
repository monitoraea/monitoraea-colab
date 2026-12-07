/* In React Native Tools must be pre-declared :-( */
import { lazy } from 'react';

const tools = {
  Agora: lazy(() => import('./Agora')),
  Communities: lazy(() => import('./Communities')),
  ProjectManager: lazy(() => import('./ProjectManager')),
  Members: lazy(() => import('./Members')),
  NetworkHome: lazy(() => import('./NetworkHome')),
  NetworkHomeCIEA: lazy(() => import('./NetworkHomeCIEA')),
  NetworkHomePPEA: lazy(() => import('./NetworkHomePPEA')),
  NetworkHomeCNE: lazy(() => import('./NetworkHomeCNE')),
  NetworkHomeIniciativas: lazy(() => import('./NetworkHomeIniciativas')),
  CIEAHome: lazy(() => import('./CIEAHome')),
  PPEAHome: lazy(() => import('./PPEAHome')),
  CNEHome: lazy(() => import('./CNEHome')),
  IniciativasHome: lazy(() => import('./IniciativasHome')),
  ECNews: lazy(() => import('./ECNews')),
  ECHome: lazy(() => import('./ECHome')),
  CMS: lazy(() => import('./CMS')),
  MenuManager: lazy(() => import('./MenuManager')),
  DashboardADM: lazy(() => import('./DashboardADM')),
  DashboardParticipation: lazy(() => import('./DashboardParticipation')),
  UmbrellaPanel: lazy(() => import('./UmbrellaPanel')),
  Atuacao: lazy(() => import('./Atuacao')),
  ScopeTopics: lazy(() => import('./ScopeTopics')),
  ScopeProposalNotification: lazy(() => import('./notifications/ScopeProposalNotification')),

  HelpNotification: lazy(() => import('./notifications/HelpNotification')),
  NewOrganizationNotification: lazy(() => import('./notifications/NewOrganizationNotification')),
  NewUserNotification: lazy(() => import('./notifications/NewUserNotification')),
  MessageNotification: lazy(() => import('./notifications/MessageNotification')),
  PublishNotification: lazy(() => import('./notifications/PublishNotification')),
  ParticipationNotification: lazy(() => import('./notifications/ParticipationNotification')),
  BroadcastNotification: lazy(() => import('./notifications/BroadcastNotification')),
  SendingBroadcastNotification: lazy(() => import('./notifications/SendingBroadcastNotification')),
  IndicationNotification: lazy(() => import('./notifications/IndicationNotification')),
  NewIndicatedProjectNotification: lazy(() => import('./notifications/NewIndicatedProjectNotification')),
  NewGTADMNotification: lazy(() => import('./notifications/NewGTADMNotification')),
  BasicReportNotification: lazy(() => import('./notifications/BasicReportNotification')),
  NewContactFromSite: lazy(() => import('./notifications/NewContactFromSite')),
  NewGeneralContactFromSite: lazy(() => import('./notifications/NewGeneralContactFromSite')),

  ORGTest: lazy(() => import('./ORGTest')),
};

export default tools;
