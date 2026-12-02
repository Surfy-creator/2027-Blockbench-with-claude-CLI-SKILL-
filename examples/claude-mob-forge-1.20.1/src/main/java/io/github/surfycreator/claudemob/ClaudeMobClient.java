package io.github.surfycreator.claudemob;

import net.minecraft.resources.ResourceLocation;
import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.client.event.EntityRenderersEvent;
import net.minecraftforge.eventbus.api.SubscribeEvent;
import net.minecraftforge.fml.common.Mod;
import software.bernie.geckolib.model.DefaultedEntityGeoModel;
import software.bernie.geckolib.renderer.GeoEntityRenderer;

/** Client-only: renders the mob from geo/entity/claude_mob.geo.json and its animation and texture. */
@Mod.EventBusSubscriber(modid = ClaudeMob.MODID, bus = Mod.EventBusSubscriber.Bus.MOD, value = Dist.CLIENT)
public final class ClaudeMobClient {
    private ClaudeMobClient() {}

    @SubscribeEvent
    public static void registerRenderers(EntityRenderersEvent.RegisterRenderers event) {
        event.registerEntityRenderer(ClaudeMob.CLAUDE.get(), ctx -> new GeoEntityRenderer<>(ctx,
                new DefaultedEntityGeoModel<>(new ResourceLocation(ClaudeMob.MODID, "claude_mob"))));
    }
}
