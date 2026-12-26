import { adminDashboardService } from "./admin.service";

export const adminDashboardStatsService = {
  async getDashboardStats() {
    return adminDashboardService.getDashboardStats();
  },
};
