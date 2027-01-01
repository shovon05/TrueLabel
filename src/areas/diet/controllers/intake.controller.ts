// Features N1 & N2: Food intake log & harmful-intake detection controller
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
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
import { IntakeService } from '../services/intake.service';
import { HarmfulIntakeService } from '../services/harmful-intake.service';
import {
  CreateIntakeLogDto,
  QueryHarmfulAlertsDto,
  QueryIntakeLogsDto,
  UpdateIntakeLogDto,
} from '../models/dto/intake-log.dto';

@Controller('diet')
@UseGuards(AuthenticatedGuard, RolesGuard)
@Roles('consumer')
export class IntakeController {
  constructor(
    private readonly intakeService: IntakeService,
    private readonly harmfulIntakeService: HarmfulIntakeService,
  ) {}

  /**
   * N1 daily food intake log, scaled nutrient totals, and active N2 alerts preview.
   */
  @Get('intake')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  @Render('areas/diet/views/intake')
  async getIntakePage(
    @Query() query: QueryIntakeLogsDto,
    @Req() req: Request,
    @Query('productId') productId?: string,
    @Query('success') success?: string,
    @Query('error') error?: string,
  ) {
    const userId = req.session.user.id;
    const data = await this.intakeService.getDailyDashboard(userId, query);

    return {
      title: 'Food intake log — TrueLabel',
      activeNav: 'intake',
      user: req.session.user,
      ...data,
      prefillProductId: productId ? Number(productId) : '',
      success: success ? decodeURIComponent(success) : null,
      error: error ? decodeURIComponent(error) : null,
      baseUrl: `/diet/intake?date=${encodeURIComponent(data.dateIso)}&`,
      itemName: 'entries',
    };
  }

  /**
   * Log a catalog or manual intake entry and trigger immediate N2 safety checks.
   */
  @Post('intake')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  async handleCreateEntry(
    @Body() dto: CreateIntakeLogDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    try {
      const { entry, alertsTriggered } = await this.intakeService.createEntry(
        req.session.user.id,
        dto,
      );
      const msg =
        alertsTriggered > 0
          ? `Logged ${entry.foodName}. ${alertsTriggered} harmful-intake alert${alertsTriggered === 1 ? '' : 's'} triggered — review immediately.`
          : `Logged ${entry.foodName} (${entry.portionGrams} g/ml).`;
      return res.redirect(
        `/diet/intake?date=${encodeURIComponent(entry.eatenDateIso)}&success=${encodeURIComponent(msg)}`,
      );
    } catch (err: any) {
      return res.redirect(
        `/diet/intake?error=${encodeURIComponent(err.message || 'Could not log food entry.')}`,
      );
    }
  }

  /**
   * Owner-only edit form for an intake log entry.
   */
  @Get('intake/:id/edit')
  @Render('areas/diet/views/intake-edit')
  async getEditEntryPage(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: Request,
    @Query('error') error?: string,
  ) {
    const entry = await this.intakeService.getEntryForOwner(req.session.user.id, id);
    return {
      title: `Edit ${entry.foodName} — Intake log`,
      activeNav: 'intake',
      user: req.session.user,
      entry,
      eatenAtInput: entry.eatenAt ? new Date(entry.eatenAt).toISOString().slice(0, 16) : '',
      error: error ? decodeURIComponent(error) : null,
    };
  }

  /**
   * Save edits to an intake log entry (owner-only) and re-run N2 safety checks.
   */
  @Post('intake/:id')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  async handleUpdateEntry(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateIntakeLogDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    try {
      const { entry, alertsTriggered } = await this.intakeService.updateEntry(
        req.session.user.id,
        id,
        dto,
      );
      const msg =
        alertsTriggered > 0
          ? `Saved changes to ${entry.foodName}. ${alertsTriggered} new safety alert${alertsTriggered === 1 ? '' : 's'} triggered.`
          : `Saved changes to ${entry.foodName}.`;
      return res.redirect(
        `/diet/intake?date=${encodeURIComponent(entry.eatenDateIso)}&success=${encodeURIComponent(msg)}`,
      );
    } catch (err: any) {
      return res.redirect(
        `/diet/intake/${id}/edit?error=${encodeURIComponent(err.message || 'Could not update entry.')}`,
      );
    }
  }

  /**
   * Delete an intake log entry (owner-only).
   */
  @Post('intake/:id/delete')
  async handleDeleteEntry(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    try {
      await this.intakeService.deleteEntry(req.session.user.id, id);
      return res.redirect(`/diet/intake?success=${encodeURIComponent('Entry removed from your intake log.')}`);
    } catch (err: any) {
      return res.redirect(`/diet/intake?error=${encodeURIComponent(err.message || 'Could not delete entry.')}`);
    }
  }

  /**
   * N2 harmful-intake alerts inbox (owner-only, DB-paginated).
   */
  @Get('alerts')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  @Render('areas/diet/views/alerts')
  async getAlertsPage(
    @Query() query: QueryHarmfulAlertsDto,
    @Req() req: Request,
    @Query('success') success?: string,
    @Query('error') error?: string,
  ) {
    const status = query.status || 'all';
    const triggerType = query.triggerType || 'all';
    const data = await this.harmfulIntakeService.getUserAlertsPaginated(req.session.user.id, {
      ...query,
      status,
      triggerType,
    });

    return {
      title: 'Harmful-intake alerts — TrueLabel',
      activeNav: 'intake-alerts',
      user: req.session.user,
      alerts: data.items,
      total: data.total,
      activeCount: data.activeCount,
      criticalActiveCount: data.criticalActiveCount,
      acknowledgedCount: data.acknowledgedCount,
      page: data.page,
      totalPages: data.totalPages,
      hasNextPage: data.hasNextPage,
      hasPrevPage: data.hasPrevPage,
      currentFilter: { status },
      selectedTriggerType: triggerType,
      success: success ? decodeURIComponent(success) : null,
      error: error ? decodeURIComponent(error) : null,
      baseUrl: '/diet/alerts?',
      itemName: 'alerts',
    };
  }

  /**
   * Acknowledge an active harmful-intake alert (owner-only).
   */
  @Post('alerts/:id/acknowledge')
  async handleAcknowledgeAlert(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    try {
      await this.harmfulIntakeService.acknowledgeAlert(req.session.user.id, id);
      return res.redirect(`/diet/alerts?success=${encodeURIComponent('Alert acknowledged.')}`);
    } catch (err: any) {
      return res.redirect(
        `/diet/alerts?error=${encodeURIComponent(err.message || 'Could not acknowledge alert.')}`,
      );
    }
  }
}
