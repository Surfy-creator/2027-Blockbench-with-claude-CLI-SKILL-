package io.github.surfycreator.claudemob;

import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.item.CreativeModeTabs;
import net.minecraft.world.item.Item;
import net.minecraftforge.common.ForgeSpawnEggItem;
import net.minecraftforge.event.BuildCreativeModeTabContentsEvent;
import net.minecraftforge.event.entity.EntityAttributeCreationEvent;
import net.minecraftforge.eventbus.api.IEventBus;
import net.minecraftforge.fml.common.Mod;
import net.minecraftforge.fml.javafmlmod.FMLJavaModLoadingContext;
import net.minecraftforge.registries.DeferredRegister;
import net.minecraftforge.registries.ForgeRegistries;
import net.minecraftforge.registries.RegistryObject;

@Mod(ClaudeMob.MODID)
public class ClaudeMob {
    public static final String MODID = "claudemob";

    private static final DeferredRegister<EntityType<?>> ENTITIES = DeferredRegister.create(ForgeRegistries.ENTITY_TYPES, MODID);
    private static final DeferredRegister<Item> ITEMS = DeferredRegister.create(ForgeRegistries.ITEMS, MODID);

    public static final RegistryObject<EntityType<ClaudeMobEntity>> CLAUDE = ENTITIES.register("claude_mob",
            () -> EntityType.Builder.of(ClaudeMobEntity::new, MobCategory.CREATURE)
                    .sized(1.0f, 1.4f)
                    .build("claude_mob"));

    public static final RegistryObject<Item> CLAUDE_SPAWN_EGG = ITEMS.register("claude_mob_spawn_egg",
            () -> new ForgeSpawnEggItem(CLAUDE, 0xD97757, 0xF0EEE6, new Item.Properties()));

    public ClaudeMob(FMLJavaModLoadingContext context) {
        IEventBus bus = context.getModEventBus();
        ENTITIES.register(bus);
        ITEMS.register(bus);
        bus.addListener(this::registerAttributes);
        bus.addListener(this::addToCreativeTab);
    }

    private void registerAttributes(EntityAttributeCreationEvent event) {
        event.put(CLAUDE.get(), ClaudeMobEntity.createAttributes().build());
    }

    private void addToCreativeTab(BuildCreativeModeTabContentsEvent event) {
        if (event.getTabKey() == CreativeModeTabs.SPAWN_EGGS) event.accept(CLAUDE_SPAWN_EGG);
    }
}
