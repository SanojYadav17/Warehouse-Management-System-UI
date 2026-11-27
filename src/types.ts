export type UserRole = "admin" | "auditor" | "technician";

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
}

export interface PalletInfo {
  id: number;
  pallet_number: string;
  barcode: string;
  item_name: string;
  quantity: number;
  location_code: string;
  loaded_by_username: string | null;
  loaded_at: string;
}

export interface WarehouseLocation {
  code: string;
  column: string;
  row: number;
  is_transfer_point: boolean;
  state: "transfer" | "free" | "occupied";
  pallet: PalletInfo | null;
}

export interface ShuttleInfo {
  identifier: string;
  status: string;
  battery_percentage: number;
  updated_at: string;
}

export interface WarehouseMapResponse {
  locations: WarehouseLocation[];
  summary: {
    total_storage: number;
    occupied_count: number;
    free_count: number;
  };
  shuttle: ShuttleInfo | null;
  server_time: string;
}

export interface DailyOccupancyPoint {
  date: string;
  occupied_count: number;
  free_count: number;
  source: "sample_snapshot" | "recorded" | "live";
}

export interface AuditorDashboardResponse {
  summary: {
    total_storage: number;
    occupied_count: number;
    free_count: number;
    occupancy_rate: number;
  };
  history: DailyOccupancyPoint[];
  history_definition: string;
  pallets: PalletInfo[];
}

export interface ManagedUser {
  id: number;
  username: string;
  role: UserRole;
  is_active: boolean;
  date_joined: string;
}
