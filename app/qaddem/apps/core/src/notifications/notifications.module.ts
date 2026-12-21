import { Controller, Get, Module } from "@nestjs/common";

@Controller("notifications")
class NotificationsController {
  @Get()
  preview() {
    return { feature: "Notifications", status: "planned" };
  }
}

@Module({ controllers: [NotificationsController] })
export class NotificationsModule {}
