// Feature F10: Food safety analytics dashboard
import {
  Controller,
  Get,
  Query,
  Render,
  Req,
  Res,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AuthenticatedGuard } from '../../../common/guards/authenticated.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { AnalyticsService } from '../services/analytics.service';
import { QueryAnalyticsDto } from '../models/dto/query-analytics.dto';

/**
 * Administrative Food Safety Analytics Controller (Feature F10 / FR8).
 * Thin controller enforcing RBAC and DTO validation; all aggregation runs in AnalyticsService.
 */
@Controller('admin/analytics')
@UseGuards(AuthenticatedGuard, RolesGuard)
@Roles('admin')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get()
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  @Render('areas/admin/views/analytics')
  async getAnalyticsPage(
    @Query() query: QueryAnalyticsDto,
    @Req() req: Request,
  ) {
    const data = await this.analyticsService.getAnalyticsDashboard(query);
    const activePage =
      data.activeTab === 'foods'
        ? data.flaggedFoods
        : data.activeTab === 'ingredients'
          ? data.flaggedIngredients
          : data.recallLog;

    const itemName =
      data.activeTab === 'foods'
        ? 'flagged foods'
        : data.activeTab === 'ingredients'
          ? 'flagged ingredients'
          : 'recall notices';

    return {
      title: 'Food safety analytics — TrueLabel',
      activeNav: 'analytics',
      user: req.session?.user || null,
      ...data,
      selectedCategory: data.selectedCategory === 'all' ? '' : data.selectedCategory,
      selectedCategoryRaw: data.selectedCategory,
      startDate: data.dateRange.startStr,
      endDate: data.dateRange.endStr,
      page: activePage.page,
      total: activePage.total,
      totalPages: activePage.totalPages,
      hasNextPage: activePage.hasNextPage,
      hasPrevPage: activePage.hasPrevPage,
      itemName,
      baseUrl: '/admin/analytics?',
    };
  }

  @Get('export')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  async exportCsv(
    @Query() query: QueryAnalyticsDto,
    @Res() res: Response,
  ) {
    const csv = await this.analyticsService.exportCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="truelabel-safety-analytics.csv"',
    );
    return res.send(csv);
  }
}
