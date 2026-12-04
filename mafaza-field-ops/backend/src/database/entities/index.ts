export * from './base';
export * from './identity.entities';
export * from './geo.entities';
export * from './catalog.entities';
export * from './schedule.entities';
export * from './field.entities';
export * from './system.entities';
import * as I from './identity.entities';
import * as G from './geo.entities';
import * as C from './catalog.entities';
import * as S from './schedule.entities';
import * as F from './field.entities';
import * as Y from './system.entities';

export const ALL_ENTITIES = [
  I.User, I.Role, I.Permission, I.RolePermission, I.UserRole, I.RefreshToken, I.LoginHistory, I.Device,
  G.Area, G.AreaVersion, G.AreaAssignment, G.Branch,
  C.ProductCategory, C.Unit, C.Product, C.Sku, C.BranchAssortment,
  S.WorkSchedule, S.ScheduleVersion, S.ScheduleException, S.WorkSession, S.OfflineSessionAuthorization,
  S.VisitPlan, S.ScheduledVisit, S.Visit, S.VisitException,
  F.LocationLog, F.Attachment, F.StockTransaction, F.OosRecord, F.SynchronizationEvent, F.CorrectionTransaction, F.Comment, F.SecurityEvent,
  Y.AuditLog, Y.Alert, Y.Notification, Y.Approval, Y.SystemSetting,
];
